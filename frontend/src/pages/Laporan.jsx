import { useEffect, useMemo, useRef, useState } from "react";
import Topbar from "../components/Topbar";
import {
  IndonesianDatePicker,
  IndonesianMonthPicker,
} from "../components/IndonesianDatePickers";
import Panel from "../components/Panel";
import Button from "../components/Button";
import api, { getErrorMessage } from "../lib/api";
import {
  endOfWeekISO,
  formatDateLongID,
  formatDateShortID,
  getWibParts,
  monthRangeISO,
  startOfWeekISO,
  todayISO as todayWibISO,
} from "../lib/wib";

const PERIOD_TYPES = [
  { id: "harian", label: "Harian", icon: "fa-calendar-day" },
  { id: "mingguan", label: "Mingguan", icon: "fa-calendar-week" },
  { id: "bulanan", label: "Bulanan", icon: "fa-calendar" },
  { id: "tahunan", label: "Tahunan", icon: "fa-calendar-days" },
];

function toCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function formatLong(dateStr) {
  return formatDateLongID(dateStr);
}

function formatShort(dateStr) {
  return formatDateShortID(dateStr);
}

function computeRange(type, refDate, month, year) {
  if (type === "harian") {
    return { start: refDate, end: refDate };
  }
  if (type === "mingguan") {
    return {
      start: startOfWeekISO(refDate),
      end: endOfWeekISO(refDate),
    };
  }
  if (type === "bulanan") {
    return monthRangeISO(month);
  }
  return { start: `${year}-01-01`, end: `${year}-12-31` };
}

export default function Laporan() {
  const now = getWibParts();
  const [periodType, setPeriodType] = useState("bulanan");
  const [refDate, setRefDate] = useState(todayWibISO());
  const [month, setMonth] = useState(
    `${now.year}-${String(now.month).padStart(2, "0")}`,
  );
  const [year, setYear] = useState(String(now.year));

  const [recap, setRecap] = useState(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(null);

  const { start, end } = useMemo(
    () => computeRange(periodType, refDate, month, year),
    [periodType, refDate, month, year],
  );

  // Penomoran request: mencegah response lama (ganti periode cepat)
  // menimpa data yang lebih baru.
  const requestSeq = useRef(0);

  const loadSummary = async () => {
    const current = ++requestSeq.current;
    setLoading(true);
    try {
      const res = await api.get("/reports/summary", { params: { start, end } });
      if (current !== requestSeq.current) return; // response sudah basi
      setRecap(res.data.data.recap);
    } catch (err) {
      if (current === requestSeq.current) {
        alert(getErrorMessage(err, "Gagal memuat rekap laporan."));
      }
    } finally {
      if (current === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    // Microtask: setLoading di dalam loadSummary tidak boleh jalan sinkron
    // di badan effect (rule react-hooks/set-state-in-effect).
    Promise.resolve().then(loadSummary);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, end]);

  const handleExport = async (format) => {
    setExporting(format);
    try {
      // `type` (periodType) dikirim supaya backend tahu kapan harus
      // menggabungkan 12 bulan sekaligus (laporan tahunan) ketimbang hanya
      // mengikuti rentang start-end apa adanya.
      const res = await api.get("/reports/attendance/export", {
        params: { start, end, format, type: periodType },
        responseType: "blob",
      });
      const blob = new Blob([res.data]);
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      const filenameSuffix =
        periodType === "tahunan" ? start.slice(0, 4) : `${start}_${end}`;
      link.download = `laporan-absensi-${filenameSuffix}.${format === "xlsx" ? "xlsx" : "pdf"}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      alert(getErrorMessage(err, "Gagal mengekspor laporan."));
    } finally {
      setExporting(null);
    }
  };

  const totalKehadiran = recap ? recap.tepatWaktu + recap.terlambat : 0;

  // Rincian izin_cuti per jenis pengajuan (izin/sakit/cuti). Sisa tanpa data
  // leave approved tampil sebagai "Izin/Cuti".
  const izinCutiTotal = recap?.izinCuti ?? 0;
  const izinCutiDetail = recap?.izinCutiDetail || {};
  const izinCutiItems = [
    { label: "Izin", value: toCount(izinCutiDetail.izin), dot: "bg-info" },
    {
      label: "Sakit",
      value: toCount(izinCutiDetail.sakit),
      dot: "bg-[#BE185D]",
    },
    { label: "Cuti", value: toCount(izinCutiDetail.cuti), dot: "bg-[#6D28D9]" },
  ];
  const izinCutiLainnya = Math.max(
    izinCutiTotal - izinCutiItems.reduce((sum, item) => sum + item.value, 0),
    0,
  );
  if (izinCutiLainnya > 0) {
    izinCutiItems.push({
      label: "Izin/Cuti",
      value: izinCutiLainnya,
      dot: "bg-info",
    });
  }

  return (
    <div className="flex-1 flex flex-col bg-background min-h-screen min-w-0">
      <Topbar title="Laporan Absensi" />
      <div className="p-4 md:p-6 flex flex-col gap-4 md:gap-5 min-w-0">
        {/* === Filter Periode === */}
        <Panel title="Filter Periode">
          <div className="flex flex-col gap-3">
            {/* Segmented control jenis periode - scrollable di layar sempit */}
            <div className="-mx-1 px-1 overflow-x-auto">
              <div className="inline-flex bg-background border border-border rounded-control p-1 gap-1 min-w-max">
                {PERIOD_TYPES.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setPeriodType(p.id)}
                    className={`flex items-center gap-1.5 h-8 px-3 rounded-control text-xs font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 ${
                      periodType === p.id
                        ? "bg-surface text-primary border border-border"
                        : "text-text-2 hover:text-text"
                    }`}
                  >
                    <i className={`fa-solid ${p.icon}`} aria-hidden="true"></i>
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              {/* Input sesuai jenis periode */}
              <div className="flex items-center gap-2 w-full sm:w-auto min-w-0">
                <i
                  className="fa-solid fa-calendar-days text-text-2 text-sm shrink-0"
                  aria-hidden="true"
                ></i>
                {(periodType === "harian" || periodType === "mingguan") && (
                  <IndonesianDatePicker
                    value={refDate}
                    onChange={setRefDate}
                  />
                )}
                {periodType === "bulanan" && (
                  <IndonesianMonthPicker value={month} onChange={setMonth} />
                )}
                {periodType === "tahunan" && (
                  <select
                    value={year}
                    onChange={(e) => setYear(e.target.value)}
                    className="h-9 px-3 bg-surface border border-border rounded-control text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-primary min-w-0"
                  >
                    {Array.from(
                      { length: 6 },
                      (_, i) => now.year - i,
                    ).map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {/* Ringkasan rentang tanggal aktif */}
              <div className="flex items-start sm:items-center gap-1.5 text-xs text-text-2 sm:ml-auto">
                <i
                  className="fa-solid fa-circle-info text-muted mt-0.5 sm:mt-0 shrink-0"
                  aria-hidden="true"
                ></i>
                <span className="break-words">
                  <span className="hidden sm:inline">Menampilkan data </span>
                  <span className="font-medium text-text tabular-nums">
                    {start === end
                      ? formatLong(start)
                      : `${formatShort(start)} — ${formatShort(end)}`}
                  </span>
                </span>
              </div>
            </div>
          </div>
        </Panel>

        {/* === Ringkasan === */}
        {loading || !recap ? (
          <Panel>
            <p className="py-2 text-center text-sm text-text-2">
              <i
                className="fa-solid fa-spinner fa-spin mr-2"
                aria-hidden="true"
              ></i>
              Memuat data laporan...
            </p>
          </Panel>
        ) : (
          <>
            <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 md:gap-4">
              <StatCard
                label="Total Kehadiran"
                value={totalKehadiran}
                breakdown={[
                  {
                    label: "Tepat waktu",
                    value: recap.tepatWaktu,
                    dot: "bg-success",
                  },
                  {
                    label: "Terlambat",
                    value: recap.terlambat,
                    dot: "bg-warning",
                  },
                ]}
              />
              <StatCard
                label="Total Izin/Cuti"
                value={recap.izinCuti}
                breakdown={izinCutiTotal > 0 ? izinCutiItems : undefined}
              />
              <StatCard label="Total Alpa" value={recap.alpa} />
              <StatCard
                label="Total Lembur"
                value={recap.lembur ?? 0}
                caption={
                  recap.totalOvertimeMinutes
                    ? `${recap.totalOvertimeMinutes} menit`
                    : undefined
                }
              />
            </div>

            {/* === Export === */}
            <Panel>
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div>
                  <div className="text-base font-semibold text-text">
                    Ekspor Laporan
                  </div>
                  <p className="mt-0.5 text-sm text-text-2">
                    Unduh rekap absensi untuk periode yang dipilih di atas.
                    {periodType === "tahunan" &&
                      " Laporan tahunan berisi gabungan 12 bulan (Januari - Desember)."}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2 sm:gap-3 shrink-0">
                  <Button
                    variant="secondary"
                    onClick={() => handleExport("pdf")}
                    disabled={exporting !== null}
                    className="w-full sm:w-auto"
                  >
                    <i
                      className={`fa-solid ${
                        exporting === "pdf"
                          ? "fa-spinner fa-spin"
                          : "fa-file-pdf"
                      }`}
                      aria-hidden="true"
                    ></i>
                    {exporting === "pdf" ? "Mengekspor..." : "Export PDF"}
                  </Button>
                  <Button
                    onClick={() => handleExport("xlsx")}
                    disabled={exporting !== null}
                    className="w-full sm:w-auto"
                  >
                    <i
                      className={`fa-solid ${
                        exporting === "xlsx"
                          ? "fa-spinner fa-spin"
                          : "fa-file-excel"
                      }`}
                      aria-hidden="true"
                    ></i>
                    {exporting === "xlsx" ? "Mengekspor..." : "Export Excel"}
                  </Button>
                </div>
              </div>
            </Panel>

            {recap.totalRecords === 0 && (
              <Panel>
                <div className="py-4 text-center">
                  <i
                    className="fa-solid fa-inbox text-2xl text-muted/60 mb-2"
                    aria-hidden="true"
                  ></i>
                  <p className="text-sm text-text-2">
                    Tidak ada data absensi pada periode ini.
                  </p>
                </div>
              </Panel>
            )}
          </>
        )}
      </div>
    </div>
  );
}

function StatCard({ label, value, caption, breakdown }) {
  return (
    <Panel bodyClassName="p-4 md:p-5 flex flex-col gap-2">
      <div className="text-xs md:text-sm text-text-2">{label}</div>
      <div className="flex items-end justify-between gap-2">
        <span className="text-xl sm:text-display font-semibold text-text tabular-nums leading-none">
          {value}
        </span>
        {caption && (
          <span className="text-xs text-text-2 tabular-nums mb-0.5">
            {caption}
          </span>
        )}
      </div>
      {breakdown && (
        <div className="flex flex-col gap-1.5 pt-2 mt-1 border-t border-border">
          {breakdown.map((b) => (
            <div
              key={b.label}
              className="flex items-center justify-between text-xs text-text-2"
            >
              <span className="flex items-center gap-1.5">
                <span
                  className={`h-1.5 w-1.5 rounded-full shrink-0 ${b.dot}`}
                  aria-hidden="true"
                ></span>
                {b.label}
              </span>
              <span className="font-medium text-text tabular-nums">
                {b.value}
              </span>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
