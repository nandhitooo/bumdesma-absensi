// Input jam 24 jam yang nilainya selalu "HH:mm" (atau "" kalau kosong).
// Memakai dua dropdown (00-23 dan 00-59) supaya tidak bergantung pada locale
// browser seperti <input type="time"> yang bisa tampil AM/PM.

const HOURS = Array.from({ length: 24 }, (_, i) => String(i).padStart(2, "0"));
const MINUTES = Array.from({ length: 60 }, (_, i) =>
  String(i).padStart(2, "0"),
);

const selectClass =
  "h-9 flex-1 min-w-0 rounded-control border border-border bg-surface px-2 text-sm text-text tabular-nums focus:border-primary disabled:bg-background disabled:text-muted";

export default function TimeInput24({
  value = "",
  onChange,
  disabled = false,
  ariaLabel = "Jam",
  className = "",
}) {
  const [hh = "", mm = ""] = value ? String(value).split(":") : [];

  const handleHour = (e) => {
    const h = e.target.value;
    if (!h) {
      onChange("");
      return;
    }
    onChange(`${h}:${MINUTES.includes(mm) ? mm : "00"}`);
  };

  const handleMinute = (e) => {
    const m = e.target.value;
    if (!m) {
      onChange("");
      return;
    }
    onChange(`${HOURS.includes(hh) ? hh : "00"}:${m}`);
  };

  return (
    <div className={`flex items-center gap-1 ${className}`}>
      <select
        aria-label={`${ariaLabel} jam`}
        value={HOURS.includes(hh) ? hh : ""}
        onChange={handleHour}
        disabled={disabled}
        className={selectClass}
      >
        <option value="">HH</option>
        {HOURS.map((h) => (
          <option key={h} value={h}>
            {h}
          </option>
        ))}
      </select>
      <span className="text-text-2" aria-hidden="true">
        :
      </span>
      <select
        aria-label={`${ariaLabel} menit`}
        value={MINUTES.includes(mm) ? mm : ""}
        onChange={handleMinute}
        disabled={disabled}
        className={selectClass}
      >
        <option value="">MM</option>
        {MINUTES.map((m) => (
          <option key={m} value={m}>
            {m}
          </option>
        ))}
      </select>
    </div>
  );
}
