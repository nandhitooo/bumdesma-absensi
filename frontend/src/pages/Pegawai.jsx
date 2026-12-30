import { useEffect, useRef, useState } from "react";
import Topbar from "../components/Topbar";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import Pagination from "../components/Pagination";
import Button from "../components/Button";
import Panel from "../components/Panel";
import Table from "../components/Table";
import StatusBadge from "../components/StatusBadge";
import api, { getErrorMessage, FILE_BASE_URL } from "../lib/api";
import { useAuth } from "../context/useAuth";
import { useModal } from "../context/useModal";

const PAGE_SIZE = 10;

export default function Pegawai() {
  const { user } = useAuth();
  const { alert, confirm } = useModal();
  const isAdmin = user?.role === "admin"; // Pimpinan hanya boleh melihat daftar pegawai
  const [pegawai, setPegawai] = useState([]);
  const [loading, setLoading] = useState(true);
  // Pagination & pencarian server-side: backend /users sudah mendukung
  // params `search`, `status`, `page`, `limit` (lihat user.controller.js).
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editData, setEditData] = useState(null);
  const [form, setForm] = useState({
    nip: "",
    name: "",
    jabatan: "",
    temporaryPassword: "",
    status: "active",
  });

  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);
  // Nilai mentah dari input; state `search` baru berubah setelah debounce.
  const [searchInput, setSearchInput] = useState("");

  // Penomoran request: mencegah response lama (mis. karena ganti halaman/
  // kata kunci cepat) menimpa data yang lebih baru.
  const requestSeq = useRef(0);

  const loadPegawai = async () => {
    const current = ++requestSeq.current;
    setLoading(true);
    try {
      const res = await api.get("/users", {
        params: { page, limit: PAGE_SIZE, search: search || undefined },
      });
      if (current !== requestSeq.current) return; // response sudah basi
      setPegawai(res.data.data);
      setTotal(res.data.meta?.total ?? res.data.data.length);
    } catch (err) {
      if (current !== requestSeq.current) return; // response sudah basi
      await alert(getErrorMessage(err, "Gagal memuat data pegawai."), {
        title: "Gagal Memuat Data",
        danger: true,
      });
    } finally {
      if (current === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    // Dipanggil lewat microtask (bukan sinkron di badan effect) supaya
    // setLoading di dalamnya tidak memicu render berantai yang di larang
    // rule react-hooks/set-state-in-effect.
    Promise.resolve().then(loadPegawai);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, search]);

  // Debounce input pencarian: jangan menembak API untuk setiap ketikan.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const handlePageChange = (p) => setPage(p);

  const openAdd = () => {
    setEditData(null);
    setForm({
      nip: "",
      name: "",
      jabatan: "",
      temporaryPassword: "",
      status: "active",
    });
    setShowModal(true);
  };

  const openEdit = (p) => {
    setEditData(p);
    setForm({
      nip: p.nip,
      name: p.name,
      jabatan: p.jabatan || "",
      temporaryPassword: "",
      status: p.status === "active" ? "active" : "inactive",
    });
    setShowModal(true);
  };

  const handleSave = async () => {
    if (!form.name || !form.jabatan) return;
    try {
      if (editData) {
        const statusChanged = form.status !== editData.status;
        if (statusChanged && form.status === "inactive") {
          const ok = await confirm(
            `Pegawai "${form.name}" tidak akan bisa login dan tidak dapat melakukan absensi selama berstatus Non-Aktif. Yakin ingin menonaktifkan?`,
            {
              title: "Nonaktifkan Pegawai",
              confirmLabel: "Ya, Nonaktifkan",
              danger: true,
            },
          );
          if (!ok) return;
        }
        await api.put(`/users/${editData.id}`, {
          name: form.name,
          jabatan: form.jabatan,
        });
        if (statusChanged) {
          await api.patch(`/users/${editData.id}/status`, {
            status: form.status,
          });
        }
      } else {
        if (!form.nip || !form.temporaryPassword) {
          await alert(
            "NIP dan password sementara wajib diisi untuk pegawai baru.",
            {
              title: "Data Belum Lengkap",
            },
          );
          return;
        }
        await api.post("/users", form);
      }
      setShowModal(false);
      setPage(1); // data baru/kata kunci baru -> kembali ke halaman pertama
      await loadPegawai();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal menyimpan data pegawai."), {
        title: "Gagal Menyimpan",
        danger: true,
      });
    }
  };

  const confirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api.delete(`/users/${deleteTarget.id}`);
      setDeleteTarget(null);
      await loadPegawai();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal menghapus pegawai."), {
        title: "Gagal Menghapus",
        danger: true,
      });
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleStatus = async (p) => {
    const nextStatus = p.status === "active" ? "inactive" : "active";
    if (nextStatus === "inactive") {
      const ok = await confirm(
        `Pegawai "${p.name}" tidak akan bisa login dan tidak dapat melakukan absensi selama berstatus Non-Aktif. Yakin ingin menonaktifkan?`,
        {
          title: "Nonaktifkan Pegawai",
          confirmLabel: "Ya, Nonaktifkan",
          danger: true,
        },
      );
      if (!ok) return;
    }
    try {
      await api.patch(`/users/${p.id}/status`, { status: nextStatus });
      await loadPegawai();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal mengubah status pegawai."), {
        title: "Gagal Mengubah Status",
        danger: true,
      });
    }
  };

  const pegawaiAvatar = (p) => {
    const initial = (p.name?.trim()?.[0] ?? "?").toUpperCase();
    const src = p.photo_url ? `${FILE_BASE_URL}${p.photo_url}` : null;
    return (
      <span className="relative inline-flex h-8 w-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary-soft text-xs font-semibold text-primary">
        {initial}
        {src && (
          <img
            src={src}
            alt={`Foto ${p.name}`}
            className="absolute inset-0 h-full w-full object-cover"
            onError={(e) => {
              e.currentTarget.style.display = "none";
            }}
          />
        )}
      </span>
    );
  };

  const statusBadge = (p) => (
    <StatusBadge tone={p.status === "active" ? "success" : "neutral"}>
      {p.status === "active" ? "Aktif" : "Non-Aktif"}
    </StatusBadge>
  );

  const statusControl = (p) =>
    isAdmin ? (
      <button
        type="button"
        onClick={() => handleToggleStatus(p)}
        title={
          p.status === "active"
            ? "Klik untuk menonaktifkan"
            : "Klik untuk mengaktifkan"
        }
        className="shrink-0 rounded-control hover:opacity-80 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        {statusBadge(p)}
      </button>
    ) : (
      statusBadge(p)
    );

  const emailCell = (p) =>
    p.email ? (
      <span className="text-text-2 break-all">{p.email}</span>
    ) : (
      <span className="inline-flex items-center gap-1.5 text-xs font-medium text-warning">
        <i className="fa-solid fa-triangle-exclamation" aria-hidden="true"></i>
        Belum diisi
      </span>
    );

  const columns = [
    {
      key: "nama",
      header: "Nama",
      mobile: "primary",
      render: (p) => (
        <div className="flex min-w-0 items-center gap-2">
          {pegawaiAvatar(p)}
          <span className="font-medium text-text break-words">{p.name}</span>
        </div>
      ),
    },
    {
      key: "jabatan",
      header: "Jabatan",
      render: (p) => <span className="text-text-2">{p.jabatan || "-"}</span>,
    },
    {
      key: "nip",
      header: "NIP",
      render: (p) => (
        <span className="text-text-2 tabular-nums break-all">{p.nip}</span>
      ),
    },
    {
      key: "email",
      header: "Email Pemulihan",
      render: emailCell,
    },
    {
      key: "status",
      header: "Status",
      mobile: "hidden",
      className: "whitespace-nowrap",
      render: (p) => statusControl(p),
    },
    ...(isAdmin
      ? [
          {
            key: "aksi",
            header: "",
            mobile: "hidden",
            className: "whitespace-nowrap text-right",
            render: (p) => (
              <div className="flex items-center justify-end gap-1">
                <Button variant="row" size="xs" onClick={() => openEdit(p)}>
                  <i
                    className="fa-solid fa-pen text-[11px]"
                    aria-hidden="true"
                  ></i>
                  Edit
                </Button>
                <Button
                  variant="rowDanger"
                  size="xs"
                  onClick={() => setDeleteTarget(p)}
                >
                  Hapus
                </Button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const renderMobileRow = (p) => (
    <div className="flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          {pegawaiAvatar(p)}
          <div className="min-w-0">
            <div className="text-sm font-medium text-text break-words">
              {p.name}
            </div>
            <div className="text-xs text-text-2 mt-0.5">
              {p.jabatan || "-"}
            </div>
          </div>
        </div>
        {statusControl(p)}
      </div>

      <dl className="grid grid-cols-2 gap-2 text-xs">
        <div className="min-w-0">
          <dt className="text-text-2">NIP</dt>
          <dd className="mt-0.5 font-medium text-text tabular-nums break-all">
            {p.nip}
          </dd>
        </div>
        <div className="min-w-0">
          <dt className="text-text-2">Email Pemulihan</dt>
          <dd className="mt-0.5 font-medium text-text">{emailCell(p)}</dd>
        </div>
      </dl>

      {isAdmin && (
        <div className="flex items-center gap-2 pt-2 border-t border-border">
          <Button variant="row" size="xs" onClick={() => openEdit(p)}>
            <i className="fa-solid fa-pen text-[11px]" aria-hidden="true"></i>
            Edit
          </Button>
          <Button
            variant="rowDanger"
            size="xs"
            onClick={() => setDeleteTarget(p)}
          >
            Hapus
          </Button>
        </div>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col bg-background min-h-screen min-w-0">
      <Topbar title="Pegawai" />
      <div className="p-4 md:p-6 flex flex-col gap-4 md:gap-5 min-w-0">
        <div className="flex flex-col sm:flex-row gap-3">
          {/* Pencarian server-side (nama / NIP) dengan debounce 400ms */}
          <div className="flex items-center gap-2 h-9 bg-surface border border-border rounded-control px-3 focus-within:border-primary w-full sm:w-72">
            <i
              className="fa-solid fa-magnifying-glass text-muted text-xs shrink-0"
              aria-hidden="true"
            ></i>
            <input
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value);
                setPage(1); // kata kunci baru -> mulai dari halaman pertama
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
                <i className="fa-solid fa-circle-xmark" aria-hidden="true"></i>
              </button>
            )}
          </div>

          {isAdmin && (
            <Button
              onClick={openAdd}
              className="w-full sm:w-auto sm:ml-auto"
            >
              <i className="fa-solid fa-plus" aria-hidden="true"></i> Tambah
              Pegawai
            </Button>
          )}
        </div>

        {loading ? (
          <Panel>
            <p className="py-2 text-center text-sm text-text-2">
              Memuat data...
            </p>
          </Panel>
        ) : pegawai.length === 0 ? (
          <Panel>
            <div className="py-4 text-center">
              <i
                className={`fa-solid ${
                  search ? "fa-magnifying-glass" : "fa-users"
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
              rows={pegawai}
              rowKey={(p) => p.id}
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

      {/* Modal Tambah/Edit - hanya bisa dibuka Admin, jadi cukup dijaga oleh tombol di atas */}
      {isAdmin && showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-md rounded-panel border border-border bg-surface p-5 shadow-overlay">
            <h2 className="mb-4 text-base font-semibold text-text">
              {editData ? "Edit Pegawai" : "Tambah Pegawai"}
            </h2>
            <div className="flex flex-col gap-3">
              <input
                className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary"
                placeholder="Nama"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <input
                className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary"
                placeholder="Jabatan"
                value={form.jabatan}
                onChange={(e) => setForm({ ...form, jabatan: e.target.value })}
              />
              {!editData && (
                <>
                  <input
                    className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary"
                    placeholder="NIP"
                    value={form.nip}
                    onChange={(e) => setForm({ ...form, nip: e.target.value })}
                  />
                  <input
                    type="password"
                    className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary"
                    placeholder="Password Sementara"
                    value={form.temporaryPassword}
                    onChange={(e) =>
                      setForm({ ...form, temporaryPassword: e.target.value })
                    }
                  />
                  <p className="-mt-1 text-xs text-text-2">
                    Pegawai akan diminta mengisi email pemulihan sendiri saat
                    pertama kali login.
                  </p>
                </>
              )}
              {editData && (
                <div>
                  <div className="mb-1.5 block text-xs font-medium text-text-2">
                    Status Keaktifan
                  </div>
                  <div className="flex gap-2">
                    {[
                      { value: "active", label: "Aktif" },
                      { value: "inactive", label: "Non-Aktif" },
                    ].map((s) => (
                      <button
                        key={s.value}
                        type="button"
                        onClick={() => setForm({ ...form, status: s.value })}
                        className={`h-9 flex-1 rounded-control border text-sm font-medium transition-colors ${
                          form.status === s.value
                            ? s.value === "active"
                              ? "border-primary bg-primary-soft text-primary"
                              : "border-border bg-background text-text"
                            : "border-border bg-surface text-text-2 hover:bg-background"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <p className="mt-1.5 text-xs text-text-2">
                    Pegawai Non-Aktif tidak dapat login dan tidak dapat
                    melakukan absensi.
                  </p>
                </div>
              )}
            </div>
            <div className="mt-5 flex gap-2">
              <Button onClick={handleSave} className="flex-1">
                Simpan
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

      {/* Modal Konfirmasi Hapus - hanya relevan untuk Admin */}
      {isAdmin && deleteTarget && (
        <ConfirmDeleteModal
          title="Hapus Pegawai"
          message={`Tindakan ini akan menghapus data pegawai "${deleteTarget.name}" secara permanen. Tindakan ini tidak dapat dibatalkan.`}
          confirmText={deleteTarget.name}
          loading={deleting}
          onCancel={() => setDeleteTarget(null)}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  );
}
