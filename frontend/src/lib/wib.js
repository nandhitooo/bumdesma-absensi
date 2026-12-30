// Util waktu bersama untuk zona waktu bisnis Asia/Jakarta (WIB, UTC+7).
// Semua tampilan jam memakai HH:mm dan tidak bergantung pada locale atau
// zona waktu browser. WIB tidak memakai DST, jadi pergeseran tetap +7 jam
// aman dipakai di semua lingkungan (termasuk browser dengan TZ berbeda).

export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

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
