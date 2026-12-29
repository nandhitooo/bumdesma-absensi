import { useEffect, useRef, useState } from "react";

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

// SESUDAH (ambil komponen tanggal lokal langsung, tidak lewat UTC):
function toISO(d) {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getSaturdaysInMonth(year, monthIndex) {
  // monthIndex: 0-11
  const dates = [];
  const d = new Date(year, monthIndex, 1);
  while (d.getMonth() === monthIndex) {
    if (d.getDay() === 6) dates.push(new Date(d));
    d.setDate(d.getDate() + 1);
  }
  return dates;
}

export default function SaturdayPicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  const selected = new Date(`${value}T00:00:00`);
  const [viewYear, setViewYear] = useState(selected.getFullYear());
  const [viewMonth, setViewMonth] = useState(selected.getMonth());

  useEffect(() => {
    function handleClickOutside(e) {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const saturdays = getSaturdaysInMonth(viewYear, viewMonth);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const handlePick = (date) => {
    onChange(toISO(date));
    setOpen(false);
  };

  const formatted = selected.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  return (
    <div className="relative" ref={wrapperRef}>
      <button
        type="button"
        onClick={() => {
          setViewYear(selected.getFullYear());
          setViewMonth(selected.getMonth());
          setOpen((o) => !o);
        }}
        className="flex h-9 w-fit items-center gap-2 rounded-control border border-border bg-surface px-3 text-sm text-text transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <i
          className="fa-solid fa-calendar-days text-text-2"
          aria-hidden="true"
        ></i>
        <span className="font-medium text-text">{formatted}</span>
        <i
          className={`fa-solid fa-chevron-down text-[11px] text-muted transition-transform ${open ? "rotate-180" : ""}`}
          aria-hidden="true"
        ></i>
      </button>

      {open && (
        <div className="absolute z-30 mt-1.5 w-72 max-w-[calc(100vw-2rem)] rounded-panel border border-border bg-surface p-3 shadow-overlay">
          <div className="mb-3 flex items-center justify-between">
            <button
              type="button"
              onClick={goPrevMonth}
              aria-label="Bulan sebelumnya"
              className="flex h-8 w-8 items-center justify-center rounded-control text-text-2 transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            >
              <i className="fa-solid fa-chevron-left text-xs" aria-hidden="true"></i>
            </button>
            <span className="text-sm font-medium text-text">
              {BULAN[viewMonth]} {viewYear}
            </span>
            <button
              type="button"
              onClick={goNextMonth}
              aria-label="Bulan berikutnya"
              className="flex h-8 w-8 items-center justify-center rounded-control text-text-2 transition-colors hover:bg-primary-soft hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1"
            >
              <i className="fa-solid fa-chevron-right text-xs" aria-hidden="true"></i>
            </button>
          </div>

          <p className="mb-2 text-xs text-text-2">
            Jadwal piket hanya berlaku setiap hari Sabtu:
          </p>

          {saturdays.length === 0 ? (
            <p className="py-3 text-center text-xs text-text-2">
              Tidak ada hari Sabtu di bulan ini.
            </p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5">
              {saturdays.map((d) => {
                const iso = toISO(d);
                const isSelected = iso === value;
                return (
                  <button
                    key={iso}
                    type="button"
                    onClick={() => handlePick(d)}
                    className={`rounded-control px-3 py-2 text-xs font-medium tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-1 ${
                      isSelected
                        ? "bg-primary text-white"
                        : "bg-background text-text-2 hover:bg-primary-soft hover:text-text"
                    }`}
                  >
                    Sabtu, {d.getDate()}
                  </button>
                );
              })}
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              const now = new Date();
              const upcoming = getSaturdaysInMonth(
                now.getFullYear(),
                now.getMonth(),
              ).find((d) => d >= now);
              const target =
                upcoming ||
                getSaturdaysInMonth(now.getFullYear(), now.getMonth() + 1)[0];
              if (target) {
                setViewYear(target.getFullYear());
                setViewMonth(target.getMonth());
                handlePick(target);
              }
            }}
            className="mt-3 w-full rounded-control border-t border-border pt-3 text-left text-xs font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
          >
            Sabtu terdekat
          </button>
        </div>
      )}
    </div>
  );
}
