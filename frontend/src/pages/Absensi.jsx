import { useEffect, useRef, useState } from "react";
import Topbar from "../components/Topbar";
import { IndonesianDatePicker } from "../components/IndonesianDatePickers";
import Pagination from "../components/Pagination";
import Button from "../components/Button";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import AdminPasswordModal from "../components/AdminPasswordModal";
import Panel from "../components/Panel";
import Table from "../components/Table";
import TimeInput24 from "../components/TimeInput24";
import StatusBadge from "../components/StatusBadge";
import api, { getErrorMessage } from "../lib/api";
import { formatWibTime, todayISO } from "../lib/wib";
import { useAuth } from "../context/useAuth";
import { useModal } from "../context/useModal";

const PAGE_SIZE = 10;

function formatJam(dateStr) {
  return formatWibTime(dateStr) || "-";
}

const STATUS_LABEL = {
  tepat_waktu: "Tepat Waktu",
  terlambat: "Terlambat",
  alpa: "Alpa",
  izin_cuti: "Izin/Cuti",
  lembur: "Lembur",
};

// Label status izin_cuti mengikuti jenis pengajuan di leaves.jenis.
// Fallback "Izin/Cuti" bila tidak ada data leave (mis. edit manual admin).
const JENIS_IZIN_LABEL = {
  izin: "Izin",
  sakit: "Sakit",
  cuti: "Cuti",
};

// Status tetap "tepat_waktu"; late_minutes > 0 menandai absen masuk masih
// dalam toleransi keterlambatan jadwal. Penanda ini disimpan backend saat
// absen/koreksi sehingga tidak berubah saat Admin mengganti jadwal.
function isWithinTolerance(status, lateMinutes) {
  return status === "tepat_waktu" && (lateMinutes ?? 0) > 0;
}

function statusLabel(status, jenisIzin, lateMinutes) {
  if (status === "izin_cuti")
    return JENIS_IZIN_LABEL[jenisIzin] || STATUS_LABEL.izin_cuti;
  if (isWithinTolerance(status, lateMinutes))
    return "Tepat Waktu (Dalam Toleransi)";
  return STATUS_LABEL[status] || status;
}

const STATUS_TONE = {
  tepat_waktu: "success",
  terlambat: "warning",
  alpa: "danger",
  izin_cuti: "info",
  lembur: "success",
};

const DELETE_ACTIONS = {
  masuk: {
    title: "Hapus Absen Masuk",
    passwordTitle: "Konfirmasi Hapus Absen Masuk",
    confirmMessage: (nama, tanggal) =>
      `Tindakan ini akan menghapus SELURUH data absensi "${nama}" pada tanggal ${tanggal}, termasuk absen pulang, secara permanen. Absen pulang tidak valid tanpa absen masuk, jadi data pulang ikut terhapus dan pegawai harus melakukan scan masuk ulang. Tindakan ini tidak dapat dibatalkan.`,
    passwordMessage:
      "Masukkan password admin untuk menghapus absen masuk beserta seluruh data absensi hari tersebut.",
    endpoint: (id) => `/attendance/${id}`,
  },
  pulang: {
    title: "Hapus Absen Pulang",
    passwordTitle: "Konfirmasi Hapus Absen Pulang",
    confirmMessage: (nama, tanggal) =>
      `Tindakan ini akan menghapus absen pulang "${nama}" pada tanggal ${tanggal}. Jam pulang, status pulang, lembur, dan lokasi pulang akan dikosongkan. Absen masuk tetap tersimpan dan pegawai dapat melakukan scan pulang ulang. Tindakan ini tidak dapat dibatalkan.`,
    passwordMessage:
      "Masukkan password admin untuk menghapus absen pulang ini.",
    endpoint: (id) => `/attendance/${id}/pulang`,
  },
  data: {
    title: "Hapus Data Absensi",
    passwordTitle: "Konfirmasi Hapus Data Absensi",
    confirmMessage: (nama, tanggal) =>
      `Tindakan ini akan menghapus data absensi "${nama}" pada tanggal ${tanggal} secara permanen. Tindakan ini tidak dapat dibatalkan.`,
    passwordMessage:
      "Masukkan password admin untuk menghapus data absensi ini.",
    endpoint: (id) => `/attendance/${id}`,
  },
};

export default function Absensi() {
  const { user } = useAuth();
  const { alert } = useModal();
  const canEdit = user?.role === "admin"; // Pimpinan hanya boleh melihat, backend juga menolak PUT-nya
  const [tanggal, setTanggal] = useState(todayISO());
  const [pegawai, setPegawai] = useState([]);
  const [absensi, setAbsensi] = useState([]);
  const [loading, setLoading] = useState(true);
  // Pagination server-side untuk daftar pegawai + pencarian nama/NIP.
  // Catatan absensi per tanggal tetap diambil utuh (max 1 record/pegawai
  // per hari) supaya penggabungan baris & hitungan "sudah absen" tetap akurat.
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editData, setEditData] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteAction, setDeleteAction] = useState(null);
  const [askDeletePassword, setAskDeletePassword] = useState(false);
  const [form, setForm] = useState({
    jam_masuk: "",
    jam_pulang: "",
    status: "alpa",
  });

  // Penomoran request: mencegah response lama (ganti tanggal/halaman cepat)
  // menimpa data yang lebih baru.
  const requestSeq = useRef(0);

  const loadData = async () => {
    const current = ++requestSeq.current;
    setLoading(true);
    try {
      const [pegawaiRes, absensiRes] = await Promise.all([
        api.get("/users", {
          params: {
            role: "pegawai",
            page,
            limit: PAGE_SIZE,
            search: search || undefined,
          },
        }),
        // Satu hari maksimal 1 record absensi per pegawai, jadi limit 500
        // aman untuk mengambil seluruh record tanggal terpilih sekaligus.
        api.get("/attendance", { params: { tanggal, limit: 500 } }),
      ]);
      if (current !== requestSeq.current) return; // response sudah basi
      setPegawai(pegawaiRes.data.data);
      setTotal(pegawaiRes.data.meta?.total ?? pegawaiRes.data.data.length);
      setAbsensi(absensiRes.data.data);
    } catch (err) {
      if (current !== requestSeq.current) return; // response sudah basi
      await alert(getErrorMessage(err, "Gagal memuat data absensi."), {
        title: "Gagal Memuat Data",
        danger: true,
      });
    } finally {
      if (current === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    // Microtask: setLoading di dalam loadData tidak boleh jalan sinkron di
    // badan effect (rule react-hooks/set-state-in-effect).
    Promise.resolve().then(loadData);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tanggal, page, search]);

  // Debounce input pencarian (400ms) sebelum dikirim ke server.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const handlePageChange = (p) => setPage(p);

  // Gabungkan seluruh pegawai dengan data absensinya pada tanggal terpilih.
  // Pegawai yang belum memiliki catatan absensi tetap ditampilkan sebagai
  // "Belum Absen" agar Admin bisa memantau dan mengoreksi siapa saja yang
  // belum tercatat kehadirannya.
  const rows = pegawai.map((p) => {
    const rec = absensi.find((a) => (a.user?.id ?? a.userId) === p.id);
    return {
      userId: p.id,
      attendanceId: rec?.id ?? null,
      nama: p.name,
      jabatan: p.jabatan,
      jam_masuk: rec?.jam_masuk ?? null,
      jam_pulang: rec?.jam_pulang ?? null,
      status: rec?.status ?? null,
      late_minutes: rec?.late_minutes ?? null,
      jenis_izin: rec?.jenis_izin ?? null,
    };
  });

  const belumAbsenCount = rows.filter((r) => !r.attendanceId).length;

  // Statistik "sudah absen": saat tidak ada filter pencarian, hitung dari
  // seluruh record absensi hari itu vs total pegawai (bukan hanya halaman
  // yang tampil). Saat pencarian aktif, hitungan mengikuti baris terfilter.
  const isFiltering = search.trim().length > 0;
  const sudahAbsen = isFiltering
    ? rows.length - belumAbsenCount
    : absensi.length;
  const totalPegawai = isFiltering ? rows.length : total;

  const openEdit = (row) => {
    setEditData(row);
    setDeleteAction(null);
    setAskDeletePassword(false);
    setForm({
      jam_masuk: formatWibTime(row.jam_masuk),
      jam_pulang: formatWibTime(row.jam_pulang),
      status: row.status || "alpa",
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    setSaving(true);
    const payload = {
      jam_masuk: form.jam_masuk
        ? `${tanggal}T${form.jam_masuk}:00+07:00`
        : null,
      jam_pulang: form.jam_pulang
        ? `${tanggal}T${form.jam_pulang}:00+07:00`
        : null,
      status: form.status,
    };
    try {
      if (editData.attendanceId) {
        await api.put(`/attendance/${editData.attendanceId}`, payload);
      } else {
        await api.post("/attendance", {
          userId: editData.userId,
          tanggal,
          ...payload,
        });
      }
      setShowModal(false);
      await loadData();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal menyimpan koreksi absensi."), {
        title: "Gagal Menyimpan",
        danger: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleAuthorizedDelete = async (adminPassword) => {
    if (!deleteAction?.attendanceId) return;
    const config = DELETE_ACTIONS[deleteAction.type];
    await api.delete(config.endpoint(deleteAction.attendanceId), {
      data: { adminPassword },
    });
    setAskDeletePassword(false);
    setDeleteAction(null);
    setShowModal(false);
    await loadData();
  };

  const deleteConfig = deleteAction ? DELETE_ACTIONS[deleteAction.type] : null;

  const renderStatus = (s, jenisIzin, lateMinutes) =>
    s ? (
      <StatusBadge tone={STATUS_TONE[s] || "neutral"}>
        {statusLabel(s, jenisIzin, lateMinutes)}
      </StatusBadge>
    ) : (
      <StatusBadge tone="neutral">Belum Absen</StatusBadge>
    );

  const columns = [
    {
      key: "nama",
      header: "Nama",
      mobile: "primary",
      render: (r) => (
        <span className="font-medium text-text break-words">{r.nama}</span>
      ),
    },
    {
      key: "jabatan",
      header: "Jabatan",
      render: (r) => <span className="text-text-2">{r.jabatan || "-"}</span>,
    },
    {
      key: "masuk",
      header: "Masuk",
      render: (r) => formatJam(r.jam_masuk),
      className: "tabular-nums whitespace-nowrap",
      headerClassName: "w-28 sm:w-32",
    },
    {
      key: "pulang",
      header: "Pulang",
      render: (r) => formatJam(r.jam_pulang),
      className: "tabular-nums whitespace-nowrap",
      headerClassName: "w-28 sm:w-32",
    },
    {
      key: "status",
      header: "Status",
      mobile: "hidden",
      className: "whitespace-nowrap",
      render: (r) => renderStatus(r.status, r.jenis_izin, r.late_minutes),
    },
    ...(canEdit
      ? [
          {
            key: "aksi",
            header: "",
            mobile: "hidden",
            className: "text-right whitespace-nowrap",
            render: (r) => (
              <Button variant="row" size="xs" onClick={() => openEdit(r)}>
                <i
                  className="fa-solid fa-pen text-[11px]"
                  aria-hidden="true"
                ></i>
                Edit
              </Button>
            ),
          },
        ]
      : []),
  ];

  const renderMobileRow = (r) => (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-text break-words">
            {r.nama}
          </div>
          <div className="text-xs text-text-2 mt-0.5">{r.jabatan || "-"}</div>
        </div>
        {renderStatus(r.status, r.jenis_izin, r.late_minutes)}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div>
          <dt className="text-text-2">Masuk</dt>
          <dd className="mt-0.5 text-sm font-medium text-text tabular-nums">
            {formatJam(r.jam_masuk)}
          </dd>
        </div>
        <div>
          <dt className="text-text-2">Pulang</dt>
          <dd className="mt-0.5 text-sm font-medium text-text tabular-nums">
            {formatJam(r.jam_pulang)}
          </dd>
        </div>
      </dl>

      {canEdit && (
        <div className="flex items-center gap-1 pt-2 border-t border-border">
          <Button variant="row" size="xs" onClick={() => openEdit(r)}>
            <i className="fa-solid fa-pen text-[11px]" aria-hidden="true"></i>
            Edit
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col bg-background min-h-screen min-w-0">
      <Topbar title="Absensi" />
      <div className="p-4 md:p-6 flex flex-col gap-4 md:gap-5 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto">
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <i
                className="fa-solid fa-calendar-days text-text-2 text-sm shrink-0"
                aria-hidden="true"
              ></i>
              <IndonesianDatePicker
                value={tanggal}
                onChange={(val) => {
                  setTanggal(val);
                  setPage(1); // tanggal baru -> mulai dari halaman pertama
                }}
              />
            </div>

            {/* Pencarian server-side (nama / NIP) dengan debounce 400ms */}
            <div className="flex items-center gap-2 h-10 bg-surface border border-border rounded-control px-3 focus-within:border-primary w-full sm:w-64">
              <i
                className="fa-solid fa-magnifying-glass text-muted text-xs shrink-0"
                aria-hidden="true"
              ></i>
              <input
                value={searchInput}
                onChange={(e) => {
                  setSearchInput(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari nama atau NIP..."
                className="outline-none text-sm text-text placeholder:text-muted bg-transparent w-full min-w-0"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchInput("");
                    setPage(1);
                  }}
                  aria-label="Hapus pencarian"
                  className="text-muted hover:text-text shrink-0 rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                >
                  <i
                    className="fa-solid fa-circle-xmark"
                    aria-hidden="true"
                  ></i>
                </button>
              )}
            </div>
          </div>

          {!loading && rows.length > 0 && (
            <div className="px-3.5 py-2 rounded-control bg-surface border border-border text-xs sm:text-sm text-text-2 w-fit max-w-full">
              <span className="tabular-nums font-medium text-text">
                {sudahAbsen} / {totalPegawai}
              </span>{" "}
              pegawai sudah absen
              {belumAbsenCount > 0 && (
                <span className="ml-2 text-danger tabular-nums">
                  ({belumAbsenCount} belum absen di halaman ini)
                </span>
              )}
            </div>
          )}
        </div>

        {loading ? (
          <Panel>
            <p className="py-2 text-center text-sm text-text-2">
              Memuat data...
            </p>
          </Panel>
        ) : rows.length === 0 ? (
          <Panel>
            <div className="py-4 text-center">
              <i
                className={`fa-solid ${
                  search ? "fa-magnifying-glass" : "fa-inbox"
                } text-2xl text-muted/60 mb-2`}
                aria-hidden="true"
              ></i>
              <p className="text-sm text-text-2">
                {search
                  ? `Tidak ada pegawai yang cocok dengan "${search}".`
                  : "Belum ada data pegawai."}
              </p>
            </div>
          </Panel>
        ) : (
          <Panel bodyClassName="">
            <Table
              columns={columns}
              rows={rows}
              rowKey={(r) => r.userId}
              renderMobileRow={renderMobileRow}
              cardBreakpoint="lg"
            />
            <div className="px-4 sm:px-5 border-t border-border">
              <Pagination
                page={page}
                limit={PAGE_SIZE}
                total={total}
                onPageChange={handlePageChange}
              />
            </div>
          </Panel>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-sm max-h-[90vh] overflow-y-auto rounded-panel border border-border bg-surface p-5 shadow-overlay">
            <h2 className="mb-1 text-base font-semibold text-text">
              Edit Absensi - {editData?.nama}
            </h2>
            {!editData?.attendanceId && (
              <p className="mb-3 text-xs text-text-2">
                Pegawai ini belum memiliki catatan absensi pada tanggal ini.
                Menyimpan akan membuat data absensi baru.
              </p>
            )}
            <div className="flex flex-col gap-3 mt-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-text-2">
                  Jam Masuk
                </label>
                <TimeInput24
                  value={form.jam_masuk}
                  onChange={(val) => setForm({ ...form, jam_masuk: val })}
                  ariaLabel="Jam Masuk"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-2">
                  Jam Pulang
                </label>
                <TimeInput24
                  value={form.jam_pulang}
                  onChange={(val) => setForm({ ...form, jam_pulang: val })}
                  ariaLabel="Jam Pulang"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-text-2">
                  Status
                </label>
                <select
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                  className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary"
                >
                  <option value="tepat_waktu">Tepat Waktu</option>
                  <option value="terlambat">Terlambat</option>
                  <option value="alpa">Alpa</option>
                  <option value="izin_cuti">Izin/Cuti</option>
                  <option value="lembur">Lembur</option>
                </select>
              </div>
            </div>
            {canEdit && editData?.attendanceId && (
              <div className="mt-4 border-t border-border pt-4">
                <p className="mb-1 text-xs font-semibold text-text">
                  Hapus Data
                </p>
                <p className="mb-2 text-xs text-text-2">
                  Aksi hapus memerlukan konfirmasi dan password admin.
                </p>
                <div className="flex flex-col gap-2">
                  {editData.jam_pulang && (
                    <Button
                      variant="danger"
                      size="sm"
                      className="w-full"
                      onClick={() =>
                        setDeleteAction({
                          type: "pulang",
                          attendanceId: editData.attendanceId,
                          nama: editData.nama,
                        })
                      }
                    >
                      Hapus Absen Pulang
                    </Button>
                  )}
                  {editData.jam_masuk && (
                    <Button
                      variant="danger"
                      size="sm"
                      className="w-full"
                      onClick={() =>
                        setDeleteAction({
                          type: "masuk",
                          attendanceId: editData.attendanceId,
                          nama: editData.nama,
                        })
                      }
                    >
                      Hapus Absen Masuk
                    </Button>
                  )}
                  {!editData.jam_masuk && (
                    <Button
                      variant="danger"
                      size="sm"
                      className="w-full"
                      onClick={() =>
                        setDeleteAction({
                          type: "data",
                          attendanceId: editData.attendanceId,
                          nama: editData.nama,
                        })
                      }
                    >
                      Hapus Data Absensi
                    </Button>
                  )}
                </div>
              </div>
            )}
            <div className="mt-5 flex gap-2">
              <Button onClick={handleSave} disabled={saving} className="flex-1">
                {saving ? "Menyimpan..." : "Simpan"}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setShowModal(false)}
                className="flex-1"
              >
                Batal
              </Button>
            </div>
          </div>
        </div>
      )}

      {canEdit && deleteAction && deleteConfig && !askDeletePassword && (
        <ConfirmDeleteModal
          title={deleteConfig.title}
          message={deleteConfig.confirmMessage(
            deleteAction.nama,
            tanggal,
          )}
          confirmText={deleteAction.nama}
          onCancel={() => setDeleteAction(null)}
          onConfirm={() => setAskDeletePassword(true)}
        />
      )}

      {canEdit && deleteAction && deleteConfig && askDeletePassword && (
        <AdminPasswordModal
          title={deleteConfig.passwordTitle}
          message={deleteConfig.passwordMessage}
          confirmLabel="Hapus"
          onCancel={() => setAskDeletePassword(false)}
          onAuthorized={handleAuthorizedDelete}
        />
      )}
    </div>
  );
}
