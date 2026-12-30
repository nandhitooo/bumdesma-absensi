'use strict';

// Util tanggal/jam bersama untuk zona waktu bisnis Asia/Jakarta (WIB, UTC+7).
// Semua perhitungan tidak bergantung pada TZ server (aman dijalankan dengan
// TZ=UTC maupun TZ=Asia/Jakarta).

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

function pad2(n) {
  return String(n).padStart(2, '0');
}

function toDate(value) {
  if (value instanceof Date) return value;
  if (value === null || value === undefined || value === '') return null;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? null : d;
}

// Komponen kalender WIB dari sebuah instant (Date / string ISO / epoch ms).
function getWibParts(value = new Date()) {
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

function toWibDateOnly(value = new Date()) {
  const parts = getWibParts(value);
  if (!parts) return '';
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}`;
}

function todayDateOnly(now = new Date()) {
  return toWibDateOnly(now);
}

// Jam WIB format 24 jam "HH:mm", atau "" kalau nilai kosong/tidak valid.
function formatWibTime(value) {
  if (!value) return '';
  const parts = getWibParts(value);
  if (!parts) return '';
  return `${pad2(parts.hour)}:${pad2(parts.minute)}`;
}

// Timestamp untuk nama file, mis. "2026-12-31-23-59-59" dalam WIB.
function formatWibTimestamp(value = new Date()) {
  const parts = getWibParts(value);
  if (!parts) return '';
  return `${parts.year}-${pad2(parts.month)}-${pad2(parts.day)}-${pad2(
    parts.hour,
  )}-${pad2(parts.minute)}-${pad2(parts.second)}`;
}

// === Helper tanggal kalender murni (YYYY-MM-DD) ===
// Aritmetika memakai Date.UTC supaya komponen kalender tidak bergeser oleh TZ.

function parseDateOnly(dateOnlyStr) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dateOnlyStr || ''));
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

function dateOnlyFromParts(year, month, day) {
  return `${year}-${pad2(month)}-${pad2(day)}`;
}

function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function lastDayOfMonthDateOnly(year, month) {
  return dateOnlyFromParts(year, month, daysInMonth(year, month));
}

function addDaysDateOnly(dateOnlyStr, amount) {
  const parts = parseDateOnly(dateOnlyStr);
  if (!parts) return dateOnlyStr;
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
function weekdayOfDateOnly(dateOnlyStr) {
  const parts = parseDateOnly(dateOnlyStr);
  if (!parts) return null;
  return new Date(
    Date.UTC(parts.year, parts.month - 1, parts.day),
  ).getUTCDay();
}

// Minggu kerja Senin s/d Minggu (inklusif).
function startOfWeekDateOnly(dateOnlyStr) {
  const weekday = weekdayOfDateOnly(dateOnlyStr);
  if (weekday === null) return dateOnlyStr;
  const diff = weekday === 0 ? -6 : 1 - weekday;
  return addDaysDateOnly(dateOnlyStr, diff);
}

function endOfWeekDateOnly(dateOnlyStr) {
  return addDaysDateOnly(startOfWeekDateOnly(dateOnlyStr), 6);
}

function monthRangeDateOnly(year, month) {
  return {
    start: dateOnlyFromParts(year, month, 1),
    end: lastDayOfMonthDateOnly(year, month),
  };
}

// Menggabungkan tanggal (YYYY-MM-DD) dan jam work_schedules (HH:mm[:ss])
// menjadi Date instant pada offset WIB (+07:00), bukan zona waktu server.
function combineDateAndTimeWib(dateOnlyStr, timeStr) {
  if (!dateOnlyStr || !timeStr) return null;
  const time = String(timeStr).trim();
  if (!/^\d{2}:\d{2}(:\d{2})?$/.test(time)) return null;
  const hhmmss = time.length === 5 ? `${time}:00` : time;
  const d = new Date(`${dateOnlyStr}T${hhmmss}+07:00`);
  return Number.isNaN(d.getTime()) ? null : d;
}

module.exports = {
  WIB_OFFSET_MS,
  pad2,
  getWibParts,
  toWibDateOnly,
  todayDateOnly,
  formatWibTime,
  formatWibTimestamp,
  parseDateOnly,
  dateOnlyFromParts,
  daysInMonth,
  lastDayOfMonthDateOnly,
  addDaysDateOnly,
  weekdayOfDateOnly,
  startOfWeekDateOnly,
  endOfWeekDateOnly,
  monthRangeDateOnly,
  combineDateAndTimeWib,
};
