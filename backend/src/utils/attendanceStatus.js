'use strict';

// Aturan status absen masuk berdasarkan jam mulai jadwal (T) dan toleransi
// keterlambatan (N), dibandingkan per menit (detik diabaikan):
//   masuk <= T            -> tepat_waktu, late_minutes 0
//   T < masuk <= T + N    -> tepat_waktu, late_minutes > 0 (penanda "dalam
//                            toleransi", tanpa nilai status/enum baru)
//   masuk > T + N         -> terlambat, late_minutes = selisih menit dari T
//
// Status tetap "tepat_waktu" untuk kasus dalam toleransi. late_minutes
// disimpan sebagai snapshot saat absen/koreksi, sehingga riwayat lama tidak
// berubah saat Admin mengganti jadwal kerja.

const { ATTENDANCE_STATUS } = require('./constants');

const MS_PER_MINUTE = 60000;

function floorToMinute(date) {
  return new Date(Math.floor(date.getTime() / MS_PER_MINUTE) * MS_PER_MINUTE);
}

// Selisih menit dari jam mulai jadwal (T). Rumus yang sama dengan hitungan
// menit terlambat sebelumnya - tidak boleh diubah.
function minutesFromScheduleStart(masukAt, scheduleStart) {
  return Math.round((masukAt.getTime() - scheduleStart.getTime()) / MS_PER_MINUTE);
}

/**
 * Menentukan status dan late_minutes untuk absen masuk (dipakai scan).
 * @param {{ masukAt?: Date|null, scheduleStart?: Date|null, toleranceMinutes?: number }} args
 * @returns {{ status: string, lateMinutes: number }}
 */
function evaluateCheckIn({ masukAt, scheduleStart, toleranceMinutes }) {
  if (
    !masukAt ||
    !scheduleStart ||
    Number.isNaN(masukAt.getTime()) ||
    Number.isNaN(scheduleStart.getTime())
  ) {
    return { status: ATTENDANCE_STATUS.TEPAT_WAKTU, lateMinutes: 0 };
  }

  const tolerance = Number.isFinite(Number(toleranceMinutes))
    ? Number(toleranceMinutes)
    : 0;
  const masukMinute = floorToMinute(masukAt).getTime();
  const startMinute = floorToMinute(scheduleStart).getTime();
  const deadlineMinute = startMinute + Math.max(tolerance, 0) * MS_PER_MINUTE;

  if (masukMinute <= startMinute) {
    return { status: ATTENDANCE_STATUS.TEPAT_WAKTU, lateMinutes: 0 };
  }

  const lateMinutes = minutesFromScheduleStart(masukAt, scheduleStart);

  if (masukMinute <= deadlineMinute) {
    // Dalam toleransi: status tetap tepat_waktu, late_minutes > 0 jadi penanda.
    return {
      status: ATTENDANCE_STATUS.TEPAT_WAKTU,
      lateMinutes: Math.max(lateMinutes, 1),
    };
  }

  return { status: ATTENDANCE_STATUS.TERLAMBAT, lateMinutes };
}

/**
 * Menentukan status & late_minutes untuk tambah/edit absensi manual oleh
 * Admin. Status pilihan Admin dihormati:
 *   - "terlambat"   -> late_minutes = selisih menit jam masuk dari T
 *   - "tepat_waktu" -> late_minutes > 0 bila masuk dalam rentang toleransi;
 *                      0 bila masuk <= T atau (pilihan sadar Admin) di luar
 *                      toleransi
 *   - status lain   -> tidak dihitung (lateMinutes undefined = biarkan)
 */
function resolveManualCheckIn({
  requestedStatus,
  masukAt,
  scheduleStart,
  toleranceMinutes,
}) {
  if (requestedStatus === ATTENDANCE_STATUS.TERLAMBAT) {
    const validDates =
      masukAt instanceof Date &&
      scheduleStart instanceof Date &&
      !Number.isNaN(masukAt.getTime()) &&
      !Number.isNaN(scheduleStart.getTime());
    const diff = validDates
      ? minutesFromScheduleStart(masukAt, scheduleStart)
      : 0;
    return {
      status: ATTENDANCE_STATUS.TERLAMBAT,
      lateMinutes: Math.max(diff, 0),
    };
  }

  if (requestedStatus === ATTENDANCE_STATUS.TEPAT_WAKTU) {
    const evaluated = evaluateCheckIn({
      masukAt,
      scheduleStart,
      toleranceMinutes,
    });
    return {
      status: ATTENDANCE_STATUS.TEPAT_WAKTU,
      lateMinutes:
        evaluated.status === ATTENDANCE_STATUS.TEPAT_WAKTU
          ? evaluated.lateMinutes
          : 0,
    };
  }

  return { status: requestedStatus, lateMinutes: undefined };
}

// Penanda tampilan "Tepat Waktu (Dalam Toleransi)".
function isWithinTolerance(status, lateMinutes) {
  return (
    status === ATTENDANCE_STATUS.TEPAT_WAKTU && Number(lateMinutes) > 0
  );
}

module.exports = {
  evaluateCheckIn,
  resolveManualCheckIn,
  isWithinTolerance,
  minutesFromScheduleStart,
  floorToMinute,
};
