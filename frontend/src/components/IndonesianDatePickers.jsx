import { useEffect, useRef, useState } from "react";
import { getWibParts, todayISO as todayWibISO } from "../lib/wib";

// Nama bulan dan hari dalam bahasa Indonesia (dipakai untuk label kalender).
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

// ISO string (yyyy-mm-dd) -> Date lokal (tengah malam lokal, bukan UTC).
function parseISO(iso) {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

// Date lokal -> ISO string (yyyy-mm-dd), ambil komponen lokal langsung.
function toISO(d) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Label panjang bahasa Indonesia, mis. "Senin, 12 Agustus 2026".
function labelPanjang(iso) {
  if (!iso) return "";
  const d = parseISO(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const hari = HARI_PANJANG[d.getDay()] || HARI_PANJANG[0];
  return `${hari}, ${d.getDate()} ${BULAN[d.getMonth()]} ${d.getFullYear()}`;
}

// Dropdown kalender bulanan penuh (7 kolom), semua label bahasa Indonesia.
// Props:
// - value: ISO string (yyyy-mm-dd) terpilih
// - onChange(iso): dipanggil saat user memilih tanggal
// - minISO / maxISO: opsional, batas tanggal yang bisa dipilih
// - placeholder: teks saat belum ada nilai
// - disabled
export function IndonesianDatePicker({
  value,
  onChange,
  minISO,
  maxISO,
  placeholder = "Pilih tanggal",
  disabled,
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  const baseDate = value ? parseISO(value) : new Date();
  // Bulan/tahun yang ditampilkan diturunkan dari `value`: state `nav` hanya
  // berlaku selama `value` belum berubah. Jadi reset/pengisian value dari luar
  // (mis. buka form edit) otomatis me-reset tampilan kalender tanpa
  // useEffect + setState di dalam effect (react-hooks/set-state-in-effect).
  const viewKey = value || "";
  const [nav, setNav] = useState(() => ({
    key: viewKey,
    year: baseDate.getFullYear(),
    month: baseDate.getMonth(),
  }));
  const view =
    nav.key === viewKey
      ? nav
      : { key: viewKey, year: baseDate.getFullYear(), month: baseDate.getMonth() };
  const viewYear = view.year;
  const viewMonth = view.month;

  // Navigasi bulan/tahun hanya mengubah state `nav` (dianggap masih milik
  // `value` saat ini), memakai updater agar dua panggilan berurutan (mis.
  // Desember -> tahun sebelumnya) tetap konsisten.
  function setViewMonth(next) {
    setNav((prev) => {
      const cur = prev.key === viewKey ? prev : view;
      return {
        key: viewKey,
        month: typeof next === "function" ? next(cur.month) : next,
        year: cur.year,
      };
    });
  }

  function setViewYear(next) {
    setNav((prev) => {
      const cur = prev.key === viewKey ? prev : view;
      return {
        key: viewKey,
        month: cur.month,
        year: typeof next === "function" ? next(cur.year) : next,
      };
    });
  }

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Grid 6 baris x 7 kolom, mulai Minggu (minggu Indonesia dimulai Minggu).
  const firstDay = new Date(viewYear, viewMonth, 1);
  const gridStart = new Date(viewYear, viewMonth, 1 - firstDay.getDay());
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(gridStart);
    d.setDate(gridStart.getDate() + i);
    cells.push(d);
  }

  const todayISO = todayWibISO();
  const isDisabled = (d) => {
    const iso = toISO(d);
    if (minISO && iso < minISO) return true;
    if (maxISO && iso > maxISO) return true;
    return false;
  };

  const label = value
    ? labelPanjang(value)
    : placeholder;

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-control border border-border bg-surface px-3 text-left text-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:bg-background disabled:text-muted"
      >
        <span
          className={`truncate ${value ? "text-text" : "text-muted"}`}
        >
          {label}
        </span>
        <i
          className={`fa-solid fa-chevron-down shrink-0 text-[11px] text-muted transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        ></i>
      </button>

      {open && (
        <div className="absolute z-30 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-panel border border-border bg-surface p-3 shadow-overlay">
          {/* Header: navigasi bulan + tahun */}
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => {
                if (viewMonth === 0) {
                  setViewMonth(11);
                  setViewYear((y) => y - 1);
                } else {
                  setViewMonth((m) => m - 1);
                }
              }}
              aria-label="Bulan sebelumnya"
              className="flex h-8 w-8 items-center justify-center rounded-control text-text-2 transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            >
              <i className="fa-solid fa-chevron-left text-xs" aria-hidden="true"></i>
            </button>
            <div className="flex items-center gap-1">
              <select
                value={viewMonth}
                onChange={(e) => setViewMonth(Number(e.target.value))}
                className="cursor-pointer bg-transparent text-sm font-medium text-text"
              >
                {BULAN.map((b, i) => (
                  <option key={b} value={i}>
                    {b}
                  </option>
                ))}
              </select>
              <select
                value={viewYear}
                onChange={(e) => setViewYear(Number(e.target.value))}
                className="cursor-pointer bg-transparent text-sm font-medium text-text"
              >
                {Array.from({ length: 12 }, (_, i) => getWibParts().year + 5 - i).map(
                  (y) => (
                    <option key={y} value={y}>
                      {y}
                    </option>
                  ),
                )}
              </select>
            </div>
            <button
              type="button"
              onClick={() => {
                if (viewMonth === 11) {
                  setViewMonth(0);
                  setViewYear((y) => y + 1);
                } else {
                  setViewMonth((m) => m + 1);
                }
              }}
              aria-label="Bulan berikutnya"
              className="flex h-8 w-8 items-center justify-center rounded-control text-text-2 transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            >
              <i className="fa-solid fa-chevron-right text-xs" aria-hidden="true"></i>
            </button>
          </div>

          {/* Nama hari, mulai Minggu */}
          <div className="mb-1 grid grid-cols-7 gap-1">
            {HARI.map((h) => (
              <div
                key={h}
                className="text-center text-xs font-medium text-muted"
              >
                {h}
              </div>
            ))}
          </div>

          {/* Grid tanggal */}
          <div className="grid grid-cols-7 gap-1">
            {cells.map((d, i) => {
              const iso = toISO(d);
              const outOfMonth = d.getMonth() !== viewMonth;
              const isSelected = value === iso;
              const isToday = iso === todayISO;
              const dis = isDisabled(d);
              return (
                <button
                  key={i}
                  type="button"
                  disabled={dis || outOfMonth}
                  onClick={() => {
                    onChange(iso);
                    setOpen(false);
                  }}
                  className={`h-8 rounded-control text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
                    isSelected
                      ? "bg-primary text-white"
                      : dis || outOfMonth
                        ? "text-muted/50"
                        : "text-text hover:bg-primary-soft"
                  } ${isToday && !isSelected ? "ring-1 ring-primary ring-inset" : ""}`}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

// Dropdown pilih bulan (yyyy-mm) pengganti <input type="month">, label
// bahasa Indonesia. Props: value ("yyyy-mm"), onChange("yyyy-mm"), disabled.
export function IndonesianMonthPicker({
  value,
  onChange,
  placeholder = "Pilih bulan",
  disabled,
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  const [year, setYear] = useState(
    value ? Number(value.split("-")[0]) : getWibParts().year,
  );
  const [month, setMonth] = useState(
    value ? Number(value.split("-")[1]) - 1 : getWibParts().month - 1,
  );

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const label = value
    ? `${BULAN[Number(value.split("-")[1]) - 1]} ${value.split("-")[0]}`
    : placeholder;

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-control border border-border bg-surface px-3 text-left text-sm transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:bg-background disabled:text-muted"
      >
        <span
          className={`truncate ${value ? "text-text" : "text-muted"}`}
        >
          {label}
        </span>
        <i
          className={`fa-solid fa-chevron-down shrink-0 text-[11px] text-muted transition-transform ${
            open ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        ></i>
      </button>

      {open && (
        <div className="absolute z-30 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-panel border border-border bg-surface p-3 shadow-overlay">
          {/* Pilih tahun dulu */}
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={() => setYear((y) => y - 1)}
              aria-label="Tahun sebelumnya"
              className="flex h-8 w-8 items-center justify-center rounded-control text-text-2 transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            >
              <i className="fa-solid fa-chevron-left text-xs" aria-hidden="true"></i>
            </button>
            <span className="text-sm font-medium text-text tabular-nums">{year}</span>
            <button
              type="button"
              onClick={() => setYear((y) => y + 1)}
              aria-label="Tahun berikutnya"
              className="flex h-8 w-8 items-center justify-center rounded-control text-text-2 transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            >
              <i className="fa-solid fa-chevron-right text-xs" aria-hidden="true"></i>
            </button>
          </div>

          {/* Grid bulan 4 kolom x 3 baris */}
          <div className="grid grid-cols-4 gap-1.5">
            {BULAN.map((b, i) => {
              const selected = month === i && value?.startsWith(String(year));
              return (
                <button
                  key={b}
                  type="button"
                  onClick={() => {
                    setMonth(i);
                    onChange(`${year}-${String(i + 1).padStart(2, "0")}`);
                    setOpen(false);
                  }}
                  className={`rounded-control px-2 py-2 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
                    selected
                      ? "bg-primary text-white"
                      : "bg-background text-text-2 hover:bg-primary-soft hover:text-text"
                  }`}
                >
                  {BULAN_SINGKAT[i]}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
