import { useEffect, useState } from "react";
import Topbar from "../components/Topbar";
import Panel from "../components/Panel";
import Table from "../components/Table";
import Button from "../components/Button";
import api, { getErrorMessage } from "../lib/api";
import {
  formatDateWithWeekdayLongID,
  formatWibTime,
  todayISO,
} from "../lib/wib";
import { useModal } from "../context/useModal";

// Batas maksimum `limit` yang diizinkan backend (lihat pagination.js).
const ATTENDANCE_LIMIT = 100;

function formatJam(dateStr) {
  return formatWibTime(dateStr) || "-";
}

function toCount(value) {
  const n = Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

export default function Dashboard() {
  const { alert } = useModal();
  const [summary, setSummary] = useState(null);
  const [activities, setActivities] = useState([]);
  const [totalAbsensi, setTotalAbsensi] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);

  const tanggal = todayISO();
  const tanggalLabel = formatDateWithWeekdayLongID(tanggal);

  const load = async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const [summaryRes, attendanceRes] = await Promise.all([
        api.get("/attendance/dashboard-summary", { params: { tanggal } }),
        api.get("/attendance", {
          params: { tanggal, limit: ATTENDANCE_LIMIT },
        }),
      ]);
      const rows = attendanceRes.data.data ?? [];
      setSummary(summaryRes.data.data);
      setActivities(rows);
      setTotalAbsensi(attendanceRes.data.meta?.total ?? rows.length);
    } catch (err) {
      setLoadError(true);
      await alert(getErrorMessage(err, "Gagal memuat data dashboard."), {
        title: "Gagal Memuat Data",
        danger: true,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Microtask: setLoading di dalam load tidak boleh jalan sinkron di badan effect.
    Promise.resolve().then(load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="flex-1 flex flex-col bg-background min-h-screen min-w-0">
      <Topbar title="Dashboard" />
      <div className="p-4 md:p-6 flex flex-col gap-4 md:gap-5 min-w-0">
        <p className="text-sm text-text-2">{tanggalLabel}</p>

        {loading ? (
          <DashboardSkeleton />
        ) : !summary ? (
          <Panel>
            <div className="py-2 text-center">
              <p className="text-sm text-text-2">
                {loadError
                  ? "Gagal memuat data dashboard. Silakan coba lagi."
                  : "Data dashboard belum tersedia."}
              </p>
              {loadError && (
                <Button
                  variant="secondary"
                  size="sm"
                  className="mt-3"
                  onClick={load}
                >
                  Coba lagi
                </Button>
              )}
            </div>
          </Panel>
        ) : (
          <DashboardContent
            summary={summary}
            activities={activities}
            totalAbsensi={totalAbsensi}
          />
        )}
      </div>
    </div>
  );
}

function DashboardContent({ summary, activities, totalAbsensi }) {
  const totalPegawai = toCount(summary.totalPegawai);
  const hadir = toCount(summary.hadir);
  const terlambat = toCount(summary.terlambat);
  const izinCuti = toCount(summary.izinCuti);
  const izinCutiDetail = summary.izinCutiDetail || {};
  const izin = toCount(izinCutiDetail.izin);
  const sakit = toCount(izinCutiDetail.sakit);
  const cuti = toCount(izinCutiDetail.cuti);
  // Sisa izin_cuti tanpa data leave approved (tampil sebagai "Izin/Cuti").
  const izinCutiLainnya = Math.max(izinCuti - izin - sakit - cuti, 0);
  const lembur = toCount(summary.lembur);
  const belumAbsen = toCount(summary.belumAbsen);

  // Rincian izin_cuti per jenis pengajuan (izin/sakit/cuti) ditambah
  // fallback "Izin/Cuti" bila ada yang tidak punya data leave.
  const izinCutiItems = [
    { key: "izin", label: "Izin", value: izin, colorClass: "bg-info" },
    { key: "sakit", label: "Sakit", value: sakit, colorClass: "bg-[#BE185D]" },
    { key: "cuti", label: "Cuti", value: cuti, colorClass: "bg-[#6D28D9]" },
    ...(izinCutiLainnya > 0
      ? [
          {
            key: "izin_cuti",
            label: "Izin/Cuti",
            value: izinCutiLainnya,
            colorClass: "bg-info",
          },
        ]
      : []),
  ];

  // Backend: "hadir" = record dengan jam_masuk, termasuk yang terlambat.
  const tepatWaktu = Math.max(hadir - terlambat, 0);

  const segments = [
    {
      key: "tepat_waktu",
      label: "Tepat waktu",
      value: tepatWaktu,
      barClass: "bg-success",
    },
    {
      key: "terlambat",
      label: "Terlambat",
      value: terlambat,
      barClass: "bg-warning",
    },
    ...izinCutiItems.map((item) => ({
      key: item.key,
      label: item.label,
      value: item.value,
      barClass: item.colorClass,
    })),
    {
      key: "belum_absen",
      label: "Belum absen",
      value: belumAbsen,
      barClass: "bg-text-2/25",
    },
  ];

  const totalSegmen = segments.reduce((sum, s) => sum + s.value, 0);
  // Pembagi aman: tidak pernah nol, dan total segmen tidak melebihi 100%.
  const basis = Math.max(totalPegawai, totalSegmen);
  const barLabel = segments
    .map((s) => `${s.label} ${s.value}`)
    .join(", ");

  const details = [
    {
      key: "terlambat",
      label: "Terlambat",
      value: terlambat,
      dotClass: "bg-warning",
    },
    {
      key: "belum_absen",
      label: "Belum absen",
      value: belumAbsen,
      dotClass: "bg-text-2",
    },
    ...izinCutiItems.map((item) => ({
      key: item.key,
      label: item.label,
      value: item.value,
      dotClass: item.colorClass,
    })),
    {
      key: "lembur",
      label: "Lembur",
      value: lembur,
      dotClass: "bg-primary",
    },
  ];

  const columns = [
    {
      key: "nama",
      header: "Nama",
      mobile: "primary",
      render: (row) => (
        <span className="font-medium text-text break-words">
          {row.user?.name || "-"}
        </span>
      ),
    },
    {
      key: "masuk",
      header: "Masuk",
      render: (row) => formatJam(row.jam_masuk),
      className: "tabular-nums whitespace-nowrap",
      headerClassName: "w-28 sm:w-36",
    },
    {
      key: "pulang",
      header: "Pulang",
      render: (row) => formatJam(row.jam_pulang),
      className: "tabular-nums whitespace-nowrap",
      headerClassName: "w-28 sm:w-36",
    },
  ];

  return (
    <>
      <Panel title="Kehadiran hari ini">
        <p className="text-xl sm:text-display font-semibold text-text">
          <span className="tabular-nums">{hadir}</span> dari{" "}
          <span className="tabular-nums">{totalPegawai}</span> pegawai sudah
          hadir
        </p>
        {totalPegawai === 0 && (
          <p className="mt-1 text-sm text-text-2">
            Belum ada pegawai aktif yang terdaftar.
          </p>
        )}

        <div
          className="mt-4 flex h-2 w-full overflow-hidden rounded-control bg-border"
          role="img"
          aria-label={`Proporsi kehadiran: ${barLabel}`}
        >
          {basis > 0 &&
            segments.map((s) =>
              s.value > 0 ? (
                <div
                  key={s.key}
                  className={s.barClass}
                  style={{ width: `${(s.value / basis) * 100}%` }}
                />
              ) : null,
            )}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2">
          {details.map((item) => (
            <div key={item.key} className="flex items-center gap-1.5">
              <span
                className={`h-1.5 w-1.5 shrink-0 rounded-full ${item.dotClass}`}
                aria-hidden="true"
              />
              <span className="text-sm text-text-2">{item.label}</span>
              <span className="text-sm font-semibold text-text tabular-nums">
                {item.value}
              </span>
            </div>
          ))}
        </div>
      </Panel>

      <Panel title="Aktivitas absensi" bodyClassName="">
        <Table
          columns={columns}
          rows={activities}
          rowKey={(row) => row.id}
          empty="Belum ada absensi yang tercatat hari ini."
          cardBreakpoint="sm"
        />
        {totalAbsensi > activities.length && (
          <p className="px-4 sm:px-5 py-3 border-t border-border text-xs text-text-2 tabular-nums">
            Menampilkan {activities.length} dari {totalAbsensi} absensi hari ini.
          </p>
        )}
      </Panel>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div
      className="flex flex-col gap-4 md:gap-5"
      aria-busy="true"
      aria-label="Memuat data dashboard"
    >
      <div className="bg-surface border border-border rounded-panel">
        <div className="px-4 sm:px-5 py-3 border-b border-border">
          <div className="h-4 w-32 rounded bg-border animate-pulse" />
        </div>
        <div className="p-4 sm:p-5 flex flex-col gap-4">
          <div className="h-7 w-64 max-w-full rounded bg-border animate-pulse" />
          <div className="h-2 w-full rounded-control bg-border animate-pulse" />
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className="h-4 w-24 rounded bg-border animate-pulse"
              />
            ))}
          </div>
        </div>
      </div>

      <div className="bg-surface border border-border rounded-panel">
        <div className="px-4 sm:px-5 py-3 border-b border-border">
          <div className="h-4 w-36 rounded bg-border animate-pulse" />
        </div>
        <div className="p-4 sm:p-5 flex flex-col gap-3">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="h-4 flex-1 rounded bg-border animate-pulse" />
              <div className="h-4 w-12 rounded bg-border animate-pulse" />
              <div className="h-4 w-12 rounded bg-border animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
