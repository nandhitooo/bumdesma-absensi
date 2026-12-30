import { useEffect, useMemo, useRef, useState } from "react";
import Pagination from "./Pagination";
import { IndonesianDatePicker } from "./IndonesianDatePickers";
import Table from "./Table";
import Button from "./Button";
import StatusBadge from "./StatusBadge";
import api, { getErrorMessage } from "../lib/api";
import { useAuth } from "../context/useAuth";
import { useModal } from "../context/useModal";

const PAGE_SIZE = 15;

// Label ramah untuk action yang dicatat backend lewat logActivity().
// Action di luar peta ini tetap tampil apa adanya (fallback).
const ACTION_LABELS = {
  LOGIN: "Login",
  LOGIN_FAILED: "Login Gagal",
  LOGOUT: "Logout",
  REFRESH_TOKEN: "Refresh Token",
  CHANGE_PASSWORD: "Ganti Password",
  CHANGE_USERNAME: "Ganti Username",
  UPDATE_EMAIL: "Perbarui Email",
  FORGOT_PASSWORD: "Lupa Password",
  RESET_PASSWORD: "Reset Password",
  CREATE_USER: "Tambah Pegawai",
  UPDATE_USER: "Ubah Pegawai",
  SET_USER_STATUS: "Ubah Status Pegawai",
  DELETE_USER: "Hapus Pegawai",
  CREATE_ADMIN_ACCOUNT: "Tambah Akun Admin",
  UPDATE_ADMIN_ACCOUNT: "Ubah Akun Admin",
  SET_ADMIN_ACCOUNT_STATUS: "Ubah Status Akun Admin",
  RESET_ADMIN_ACCOUNT_PASSWORD: "Reset Password Akun Admin",
  DELETE_ADMIN_ACCOUNT: "Hapus Akun Admin",
  SCAN_ABSENSI: "Scan Absensi",
  KOREKSI_ABSENSI: "Koreksi Absensi",
  HAPUS_ABSENSI: "Hapus Absensi",
  UPDATE_SETTINGS: "Ubah Parameter Sistem",
  UPDATE_WORK_SCHEDULE: "Ubah Jadwal Kerja",
  GENERATE_QR_CODE: "Generate QR Code",
  CREATE_LEAVE: "Ajukan Izin/Cuti",
  REVIEW_LEAVE: "Review Izin/Cuti",
  DECIDE_LEAVE: "Putusan Izin/Cuti",
  CREATE_PIKET: "Buat Jadwal Piket",
  UPDATE_PIKET: "Ubah Jadwal Piket",
  REMOVE_PIKET: "Hapus Jadwal Piket",
  EXPORT_REPORT: "Ekspor Laporan",
  SEND_NOTIFICATION: "Kirim Notifikasi",
  REGISTER_PUSH_TOKEN: "Daftar Push Token",
};

// Tone badge per kelompok action (prefix yang dikenali).
function actionTone(action) {
  const a = String(action || "").toUpperCase();
  if (a.includes("DELETE") || a.includes("REMOVE") || a === "LOGIN_FAILED")
    return "danger";
  if (a.includes("CREATE") || a === "LOGIN" || a.includes("SUCCESS"))
    return "success";
  if (a.includes("UPDATE") || a.includes("SET_") || a.includes("RESET"))
    return "info";
  return "neutral";
}

function formatWaktu(dateStr) {
  if (!dateStr) return "-";
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return "-";
  return d.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function logActor(log) {
  return (
    log.adminAccount?.name || log.admin?.name || log.user?.name || "-"
  );
}

function logRole(log) {
  return (
    log.actor_type ||
    log.adminAccount?.role ||
    (log.user ? "pegawai" : "")
  );
}

function actionBadge(log) {
  return (
    <StatusBadge tone={actionTone(log.action)}>
      {ACTION_LABELS[log.action] || log.action}
    </StatusBadge>
  );
}

// Card daftar log aktivitas sistem (GET /api/activity-logs, admin-only di
// backend). Dipakai di halaman Pengaturan. Data baru dimuat saat `expanded`
// bernilai true supaya halaman Pengaturan tidak menembak API ekstra tiap buka.
export default function AktivitasLogCard() {
  const { user } = useAuth();
  const { alert } = useModal();
  const isAdmin = user?.role === "admin";

  // Filter sesuai query params yang didukung backend:
  // GET /api/activity-logs?action=&start=&end=&page=&limit=
  const [action, setAction] = useState("");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [page, setPage] = useState(1);

  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState(false);

  // Nilai draft tanggal, "committed" lewat tombol Terapkan.
  const [draftStart, setDraftStart] = useState("");
  const [draftEnd, setDraftEnd] = useState("");

  // Debounce filter action (400ms) supaya tidak request tiap ketikan.
  const [actionInput, setActionInput] = useState("");
  const requestSeq = useRef(0);

  useEffect(() => {
    const t = setTimeout(() => setAction(actionInput), 400);
    return () => clearTimeout(t);
  }, [actionInput]);

  const loadLogs = async () => {
    const current = ++requestSeq.current;
    setLoading(true);
    try {
      const res = await api.get("/activity-logs", {
        params: {
          action: action || undefined,
          start: startDate ? `${startDate}T00:00:00` : undefined,
          end: endDate ? `${endDate}T23:59:59` : undefined,
          page,
          limit: PAGE_SIZE,
        },
      });
      if (current !== requestSeq.current) return; // response sudah basi
      setLogs(res.data.data ?? []);
      setTotal(res.data.meta?.total ?? 0);
    } catch (err) {
      if (current !== requestSeq.current) return;
      await alert(getErrorMessage(err, "Gagal memuat log aktivitas."), {
        title: "Gagal Memuat Data",
        danger: true,
      });
    } finally {
      if (current === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAdmin || !expanded) return;
    Promise.resolve().then(loadLogs);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, startDate, endDate, page, isAdmin, expanded]);

  const applyDateFilter = () => {
    setStartDate(draftStart);
    setEndDate(draftEnd);
    setPage(1);
  };

  const resetFilters = () => {
    setActionInput("");
    setAction("");
    setDraftStart("");
    setDraftEnd("");
    setStartDate("");
    setEndDate("");
    setPage(1);
  };

  const activeFilterCount = useMemo(
    () => [action, startDate, endDate].filter(Boolean).length,
    [action, startDate, endDate],
  );

  if (!isAdmin) return null; // Pimpinan tidak melihat card ini sama sekali

  const columns = [
    {
      key: "waktu",
      header: "Waktu",
      mobile: "hidden",
      className: "whitespace-nowrap text-text-2 tabular-nums",
      render: (log) => formatWaktu(log.created_at),
    },
    {
      key: "aktor",
      header: "Aktor",
      mobile: "primary",
      render: (log) => (
        <>
          <div className="font-medium text-text break-words">
            {logActor(log)}
          </div>
          {logRole(log) && (
            <div className="mt-0.5 text-xs capitalize text-text-2">
              {logRole(log)}
            </div>
          )}
        </>
      ),
    },
    {
      key: "action",
      header: "Action",
      mobile: "hidden",
      className: "whitespace-nowrap",
      render: (log) => actionBadge(log),
    },
    {
      key: "deskripsi",
      header: "Deskripsi",
      className: "text-text-2 break-words",
      render: (log) => log.description || "-",
    },
  ];

  const renderMobileRow = (log) => (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="text-sm font-medium text-text break-words">
            {logActor(log)}
          </div>
          {logRole(log) && (
            <div className="mt-0.5 text-xs capitalize text-text-2">
              {logRole(log)}
            </div>
          )}
        </div>
        {actionBadge(log)}
      </div>
      <div className="text-xs text-text-2 tabular-nums">
        {formatWaktu(log.created_at)}
      </div>
      {log.description && (
        <p className="text-sm text-text-2 break-words">{log.description}</p>
      )}
    </div>
  );

  return (
    <section className="rounded-panel border border-border bg-surface">
      {/* Header card + toggle expand */}
      <button
        type="button"
        onClick={() => setExpanded((e) => !e)}
        aria-expanded={expanded}
        className="flex w-full flex-wrap items-center justify-between gap-3 rounded-panel px-4 py-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 sm:px-5"
      >
        <span className="flex flex-wrap items-center gap-2">
          <span className="text-base font-semibold text-text">
            Log Aktivitas Sistem
          </span>
          {total > 0 && (
            <StatusBadge tone="neutral" dot={false}>
              {total}
            </StatusBadge>
          )}
        </span>
        <i
          className={`fa-solid fa-chevron-down text-xs text-muted transition-transform ${
            expanded ? "rotate-180" : ""
          }`}
          aria-hidden="true"
        ></i>
      </button>

      {expanded && (
        <div className="border-t border-border">
          {/* Filter */}
          <div className="flex flex-col gap-3 px-4 py-4 sm:px-5 lg:flex-row lg:flex-wrap lg:items-end">
            <div className="flex flex-col gap-1">
              <label
                htmlFor="log-action-filter"
                className="text-xs font-medium text-text-2"
              >
                Cari Action
              </label>
              <input
                id="log-action-filter"
                value={actionInput}
                onChange={(e) => {
                  setActionInput(e.target.value);
                  setPage(1);
                }}
                placeholder="mis. LOGIN, CREATE_USER..."
                className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary lg:w-56"
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-text-2">
                Tanggal Mulai
              </label>
              <div className="w-full lg:w-52">
                <IndonesianDatePicker
                  value={draftStart}
                  maxISO={draftEnd || undefined}
                  onChange={setDraftStart}
                />
              </div>
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-xs font-medium text-text-2">
                Tanggal Selesai
              </label>
              <div className="w-full lg:w-52">
                <IndonesianDatePicker
                  value={draftEnd}
                  minISO={draftStart || undefined}
                  onChange={setDraftEnd}
                />
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button onClick={applyDateFilter} size="sm">
                Terapkan
              </Button>
              {activeFilterCount > 0 && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={resetFilters}
                >
                  Reset ({activeFilterCount})
                </Button>
              )}
            </div>
          </div>

          {/* Tabel */}
          <div className="border-t border-border">
            {loading ? (
              <div className="px-4 py-8 text-center text-sm text-text-2 sm:px-5">
                <i
                  className="fa-solid fa-spinner fa-spin mr-2"
                  aria-hidden="true"
                ></i>
                Memuat log aktivitas...
              </div>
            ) : logs.length === 0 ? (
              <div className="px-4 py-8 text-center sm:px-5">
                <i
                  className="fa-solid fa-clipboard-list text-2xl text-muted/60 mb-2"
                  aria-hidden="true"
                ></i>
                <p className="text-sm text-text-2">
                  Tidak ada log yang cocok dengan filter.
                </p>
              </div>
            ) : (
              <>
                <Table
                  columns={columns}
                  rows={logs}
                  rowKey={(log) => log.id}
                  renderMobileRow={renderMobileRow}
                  cardBreakpoint="md"
                />
                <div className="border-t border-border px-4 sm:px-5">
                  <Pagination
                    page={page}
                    limit={PAGE_SIZE}
                    total={total}
                    onPageChange={setPage}
                  />
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
