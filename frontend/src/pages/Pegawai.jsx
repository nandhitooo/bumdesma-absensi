import { useEffect, useRef, useState } from "react";
import Topbar from "../components/Topbar";
import ConfirmDeleteModal from "../components/ConfirmDeleteModal";
import Pagination from "../components/Pagination";
import Button from "../components/Button";
import Panel from "../components/Panel";
import Table from "../components/Table";
import StatusBadge from "../components/StatusBadge";
import api, { getErrorMessage } from "../lib/api";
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
        <span className="font-medium text-text break-words">{p.name}</span>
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
        <div className="min-w-0">
          <div className="text-sm font-medium text-text break-words">
            {p.name}
          </div>
          <div className="text-xs text-text-2 mt-0.5">{p.jabatan || "-"}</div>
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
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-md shadow-2xl">
            <h2 className="text-lg font-extrabold text-gray-800 mb-4">
              {editData ? "Edit Pegawai" : "Tambah Pegawai"}
            </h2>
            <div className="flex flex-col gap-3">
              <input
                className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-400"
                placeholder="Nama"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
              <input
                className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-400"
                placeholder="Jabatan"
                value={form.jabatan}
                onChange={(e) => setForm({ ...form, jabatan: e.target.value })}
              />
              {!editData && (
                <>
                  <input
                    className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-400"
                    placeholder="NIP"
                    value={form.nip}
                    onChange={(e) => setForm({ ...form, nip: e.target.value })}
                  />
                  <input
                    type="password"
                    className="px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-400"
                    placeholder="Password Sementara"
                    value={form.temporaryPassword}
                    onChange={(e) =>
                      setForm({ ...form, temporaryPassword: e.target.value })
                    }
                  />
                  <p className="text-xs text-gray-400 font-semibold -mt-1">
                    Pegawai akan diminta mengisi email pemulihan sendiri saat
                    pertama kali login.
                  </p>
                </>
              )}
              {editData && (
                <div>
                  <div className="text-xs font-bold text-gray-500 mb-1.5">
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
                        className={`flex-1 py-2 rounded-xl text-sm font-bold border transition-all ${
                          form.status === s.value
                            ? s.value === "active"
                              ? "bg-green-100 text-green-700 border-green-300"
                              : "bg-gray-100 text-gray-700 border-gray-300"
                            : "bg-white text-gray-400 border-gray-200 hover:bg-gray-50"
                        }`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                  <p className="text-xs text-gray-400 font-semibold mt-1.5">
                    Pegawai Non-Aktif tidak dapat login dan tidak dapat
                    melakukan absensi.
                  </p>
                </div>
              )}
            </div>
            <div className="flex gap-3 mt-5">
              <button
                onClick={handleSave}
                className="flex-1 py-2.5 rounded-xl text-white font-bold text-sm hover:opacity-90"
                style={{ backgroundColor: "#1a7a1a" }}
              >
                Simpan
              </button>
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 py-2.5 rounded-xl text-gray-600 font-bold text-sm bg-gray-100 hover:bg-gray-200"
              >
                Batal
              </button>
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
