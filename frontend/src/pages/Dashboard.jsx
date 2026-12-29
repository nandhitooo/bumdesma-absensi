import { useEffect, useState } from "react";
import Topbar from "../components/Topbar";
import api, { getErrorMessage } from "../lib/api";
import { useModal } from "../context/useModal";

// Batas maksimum `limit` yang diizinkan backend (lihat pagination.js).
const ATTENDANCE_LIMIT = 100;

const STATUS_LABEL = {
  tepat_waktu: "Tepat waktu",
  terlambat: "Terlambat",
  alpa: "Alpa",
  izin_cuti: "Izin/Cuti",
  lembur: "Lembur",
};

// Tanggal lokal (bukan UTC) supaya sebelum 07.00 WIB tidak mundur ke hari kemarin.
function formatLocalDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatTanggalIndonesia(date) {
  const label = date.toLocaleDateString("id-ID", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

function formatJam(dateStr) {
  if (!dateStr) return "-";
  return new Date(dateStr).toTimeString().slice(0, 5);
}

function statusLabel(status) {
  if (!status) return "Belum absen";
  return STATUS_LABEL[status] || status;
}

function statusBadgeClass(status) {
  if (status === "tepat_waktu" || status === "lembur") {
    return "bg-green-50 text-green-primary";
  }
  if (status === "terlambat") return "bg-amber-50 text-amber-700";
  if (status === "izin_cuti") return "bg-blue-50 text-blue-600";
  return "bg-gray-100 text-gray-500";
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

  const today = new Date();
  const tanggal = formatLocalDate(today);
  const tanggalLabel = formatTanggalIndonesia(today);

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
    <div className="flex-1 flex flex-col bg-gray-100 min-h-screen min-w-0">
      <Topbar title="Dashboard" />
      <div className="p-4 md:p-6 flex flex-col gap-5 min-w-0">
        <p className="text-sm md:text-base font-bold text-gray-600">
          {tanggalLabel}
        </p>

        {loading ? (
          <DashboardSkeleton />
        ) : !summary ? (
          <div className="bg-white border border-gray-200 rounded-xl p-6 text-center">
            <p className="text-sm font-semibold text-gray-500">
              {loadError
                ? "Gagal memuat data dashboard. Silakan coba lagi."
                : "Data dashboard belum tersedia."}
            </p>
            {loadError && (
              <button
                onClick={load}
                className="mt-3 px-4 py-2 rounded-xl border border-gray-200 text-sm font-bold text-gray-700 hover:bg-gray-50 transition-all"
              >
                Coba lagi
              </button>
            )}
          </div>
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
  const lembur = toCount(summary.lembur);
  const belumAbsen = toCount(summary.belumAbsen);

  // "hadir" sudah termasuk yang terlambat; jepit agar tidak negatif.
  const tepatWaktu = Math.max(hadir - terlambat, 0);

  const segments = [
    {
      key: "tepat_waktu",
      label: "Tepat waktu",
      value: tepatWaktu,
      barClass: "bg-green-primary",
      dotClass: "bg-green-primary",
    },
    {
      key: "terlambat",
      label: "Terlambat",
      value: terlambat,
      barClass: "bg-amber-400",
      dotClass: "bg-amber-400",
    },
    {
      key: "izin_cuti",
      label: "Izin/Cuti",
      value: izinCuti,
      barClass: "bg-blue-400",
      dotClass: "bg-blue-400",
    },
    {
      key: "belum_absen",
      label: "Belum absen",
      value: belumAbsen,
      barClass: "bg-gray-300",
      dotClass: "bg-gray-300",
    },
  ];

  const totalSegmen = segments.reduce((sum, s) => sum + s.value, 0);
  // Pembagi aman: tidak pernah nol, dan tidak melebihi 100% saat data janggal.
  const basis = Math.max(totalPegawai, totalSegmen);
  const barLabel = segments
    .map((s) => `${s.label} ${s.value}`)
    .join(", ");

  return (
    <>
      <section className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 min-w-0">
        <p className="text-xs font-extrabold uppercase tracking-wider text-gray-400">
          Kehadiran hari ini
        </p>
        <h2 className="mt-1.5 text-2xl sm:text-3xl lg:text-4xl font-extrabold leading-tight tracking-tight text-gray-800">
          <span className="text-green-primary tabular-nums">{hadir}</span> dari{" "}
          <span className="tabular-nums">{totalPegawai}</span> pegawai sudah
          hadir
        </h2>
        {totalPegawai === 0 && (
          <p className="mt-1 text-sm font-semibold text-gray-500">
            Belum ada pegawai aktif yang terdaftar.
          </p>
        )}

        <div
          className="mt-5 flex h-3 w-full overflow-hidden rounded-xl bg-gray-100"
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

        <div className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
          {segments.map((s) => (
            <div key={s.key} className="flex items-center gap-1.5">
              <span
                className={`h-2 w-2 shrink-0 rounded-sm ${s.dotClass}`}
                aria-hidden="true"
              />
              <span className="text-sm font-semibold text-gray-600">
                {s.label}
              </span>
              <span className="text-sm font-extrabold text-gray-800 tabular-nums">
                {s.value}
              </span>
            </div>
          ))}
        </div>

        <p className="mt-4 pt-3 border-t border-gray-100 text-xs font-semibold text-gray-500">
          Lembur:{" "}
          <span className="font-extrabold text-gray-700 tabular-nums">
            {lembur}
          </span>{" "}
          pegawai
        </p>
      </section>

      <section className="bg-white border border-gray-200 rounded-xl overflow-hidden min-w-0">
        <div className="px-4 sm:px-5 py-4 border-b border-gray-100">
          <h2 className="text-base sm:text-lg font-extrabold text-gray-800">
            Absensi hari ini
          </h2>
        </div>

        {activities.length === 0 ? (
          <p className="px-4 sm:px-5 py-8 text-center text-sm font-semibold text-gray-500">
            Belum ada absensi yang tercatat hari ini.
          </p>
        ) : (
          <>
            <table className="w-full table-fixed">
              <colgroup>
                <col />
                <col className="w-[68px] sm:w-[130px]" />
                <col className="w-[68px] sm:w-[130px]" />
                <col className="w-[98px] sm:w-[170px]" />
              </colgroup>
              <thead>
                <tr className="border-b border-gray-100">
                  <th className="text-left px-2 sm:px-5 py-3 sm:py-4 text-xs sm:text-sm font-extrabold text-gray-700">
                    Nama
                  </th>
                  <th className="text-left px-2 sm:px-5 py-3 sm:py-4 text-xs sm:text-sm font-extrabold text-gray-700">
                    Jam masuk
                  </th>
                  <th className="text-left px-2 sm:px-5 py-3 sm:py-4 text-xs sm:text-sm font-extrabold text-gray-700">
                    Jam pulang
                  </th>
                  <th className="text-left px-2 sm:px-5 py-3 sm:py-4 text-xs sm:text-sm font-extrabold text-gray-700">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {activities.map((a, i) => (
                  <tr
                    key={a.id}
                    className={i % 2 === 0 ? "bg-gray-50" : "bg-white"}
                  >
                    <td className="px-2 sm:px-5 py-3 text-sm sm:text-base font-extrabold text-gray-800 break-words">
                      {a.user?.name || "-"}
                    </td>
                    <td className="px-2 sm:px-5 py-3 text-xs sm:text-sm font-extrabold text-gray-800 tabular-nums whitespace-nowrap">
                      {formatJam(a.jam_masuk)}
                    </td>
                    <td className="px-2 sm:px-5 py-3 text-xs sm:text-sm font-extrabold text-gray-800 tabular-nums whitespace-nowrap">
                      {formatJam(a.jam_pulang)}
                    </td>
                    <td className="px-2 sm:px-5 py-3">
                      <span
                        className={`inline-block px-2 sm:px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap ${statusBadgeClass(a.status)}`}
                      >
                        {statusLabel(a.status)}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {totalAbsensi > activities.length && (
              <p className="px-4 sm:px-5 py-3 border-t border-gray-100 text-xs font-semibold text-gray-500 tabular-nums">
                Menampilkan {activities.length} dari {totalAbsensi} absensi hari
                ini.
              </p>
            )}
          </>
        )}
      </section>
    </>
  );
}

function DashboardSkeleton() {
  return (
    <div
      className="flex flex-col gap-5"
      aria-busy="true"
      aria-label="Memuat data dashboard"
    >
      <div className="bg-white border border-gray-200 rounded-xl p-4 sm:p-6 flex flex-col gap-4">
        <div className="h-3 w-32 rounded bg-gray-200 animate-pulse" />
        <div className="h-8 w-full max-w-md rounded-lg bg-gray-200 animate-pulse" />
        <div className="h-3 w-full rounded-xl bg-gray-200 animate-pulse" />
        <div className="flex flex-wrap gap-x-6 gap-y-2">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-4 w-24 rounded bg-gray-200 animate-pulse"
            />
          ))}
        </div>
        <div className="h-3 w-28 rounded bg-gray-200 animate-pulse" />
      </div>

      <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
        <div className="px-4 sm:px-5 py-4 border-b border-gray-100">
          <div className="h-5 w-36 rounded bg-gray-200 animate-pulse" />
        </div>
        <div className="p-4 sm:p-5 flex flex-col gap-3">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="flex items-center gap-4">
              <div className="h-4 flex-1 rounded bg-gray-200 animate-pulse" />
              <div className="h-4 w-10 rounded bg-gray-200 animate-pulse" />
              <div className="h-4 w-10 rounded bg-gray-200 animate-pulse" />
              <div className="h-5 w-16 sm:w-24 rounded-lg bg-gray-200 animate-pulse" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
