// Util waktu bersama untuk zona waktu bisnis Asia/Jakarta (WIB, UTC+7).
// Semua tampilan jam memakai HH:mm dan tidak bergantung pada locale atau
// zona waktu browser. WIB tidak memakai DST, jadi pergeseran tetap +7 jam
// aman dipakai di semua lingkungan (termasuk browser dengan TZ berbeda).

export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const BULAN = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const BULAN_SINGKAT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "Mei",
  "Jun",
  "Jul",
  "Agu",
  "Sep",
  "Okt",
  "Nov",
  "Des",
];

const HARI = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

const HARI_PANJANG = [
  "Minggu",
  "Senin",
  "Selasa",
  "Rabu",
  "Kamis",
  "Jumat",
  "Sabtu",
];

function pad2(n) {
  return String(n).padStart(2, "0");
}

function toDate(value) {
  if (value instanceof Date) return value;
  if (value === null || value === undefined || value === "") return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Komponen kalender WIB dari sebuah instant (Date / string ISO / epoch ms).
export function getWibParts(value = new Date()) {
  const date = toDate(value);
  if (!date) return null;
  const shifted = new Date(date.getTime() + WIB_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
    weekday: shifted.getUTCDay(),
  };
}

// Jam WIB format 24 jam "HH:mm", atau "" kalau nilai kosong/tidak valid.
export function formatWibTime(value) {
  if (value === null || value === undefined || value === "") return "";
  const parts = getWibParts(value);
  if (!parts) return "";
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

// Tanggal + jam WIB, mis. "30 Des 2026, 14:05".
export function formatWibDateTime(value) {
  if (value === null || value === undefined || value === "") return "";
  const parts = getWibParts(value);
  if (!parts) return "";
  return `${pad2(parts.day)} ${BULAN_SINGKAT[parts.month - 1]} ${parts.year}, ${pad2(
    parts.hour,
  )}:${pad2(parts.minute)}`;
}

// === Helper tanggal kalender murni (YYYY-MM-DD) ===
// Semua aritmetika memakai Date.UTC supaya komponen kalender tidak bergeser
// oleh zona waktu browser/server.

export function parseDateOnly(iso) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ""));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

export function dateOnlyFromParts(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

// Tanggal kalender WIB (YYYY-MM-DD) dari sebuah instant.
export function dateOnlyWib(value = new Date()) {
  const parts = getWibParts(value);
  if (!parts) return "";
  return dateOnlyFromParts(parts.year, parts.month, parts.day);
}

// "Hari ini" menurut kalender WIB, tidak bergantung pada zona waktu browser.
export function todayISO(now = new Date()) {
  return dateOnlyWib(now);
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function lastDayOfMonthISO(year, month) {
  return dateOnlyFromParts(year, month, daysInMonth(year, month));
}

export function addDaysISO(iso, amount) {
  const parts = parseDateOnly(iso);
  if (!parts) return iso;
  const d = new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day + amount),
  );
  return dateOnlyFromParts(
    d.getUTCFullYear(),
    d.getUTCMonth() + 1,
    d.getUTCDate(),
  );
}

// 0 = Minggu, 1 = Senin, ... 6 = Sabtu.
export function weekdayOfISO(iso) {
  const parts = parseDateOnly(iso);
  if (!parts) return null;
  return new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day),
  ).getUTCDay();
}

// Minggu kerja Senin s/d Minggu (inklusif).
export function startOfWeekISO(iso) {
  const weekday = weekdayOfISO(iso);
  if (weekday === null) return iso;
  const diff = weekday === 0 ? -6 : 1 - weekday;
  return addDaysISO(iso, diff);
}

export function endOfWeekISO(iso) {
  return addDaysISO(startOfWeekISO(iso), 6);
}

export function monthRangeISO(monthStr) {
  const [year, month] = String(monthStr || "")
    .split("-")
    .map(Number);
  if (!year || !month || month < 1 || month > 12) return null;
  return {
    start: dateOnlyFromParts(year, month, 1),
    end: lastDayOfMonthISO(year, month),
  };
}

export function formatDateLongID(iso) {
  const parts = parseDateOnly(iso);
  if (!parts) return iso || "";
  return `${parts.day} ${BULAN[parts.month - 1]} ${parts.year}`;
}

export function formatDateShortID(iso) {
  const parts = parseDateOnly(iso);
  if (!parts) return iso || "";
  return `${parts.day} ${BULAN_SINGKAT[parts.month - 1]} ${parts.year}`;
}

export function formatDateWithWeekdayLongID(iso) {
  const parts = parseDateOnly(iso);
  const weekday = weekdayOfISO(iso);
  if (!parts || weekday === null) return iso || "";
  return `${HARI_PANJANG[weekday]}, ${parts.day} ${
    BULAN[parts.month - 1]
  } ${parts.year}`;
}

export function formatDateWithWeekdayShortID(iso) {
  const parts = parseDateOnly(iso);
  const weekday = weekdayOfISO(iso);
  if (!parts || weekday === null) return iso || "";
  return `${HARI[weekday]}, ${parts.day} ${
    BULAN_SINGKAT[parts.month - 1]
  } ${parts.year}`;
}
