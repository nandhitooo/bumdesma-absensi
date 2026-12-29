import { useEffect, useRef, useState } from "react";
import Topbar from "../components/Topbar";
import SaturdayPicker from "../components/SaturdayPicker";
import Pagination from "../components/Pagination";
import PiketRotationCard from "../components/PiketRotationCard";
import Button from "../components/Button";
import Panel from "../components/Panel";
import Table from "../components/Table";
import StatusBadge from "../components/StatusBadge";
import api, { getErrorMessage } from "../lib/api";
import { useAuth } from "../context/useAuth";
import { useModal } from "../context/useModal";

const PAGE_SIZE = 10;

// Mencari Sabtu terdekat (hari ini kalau kebetulan Sabtu, atau Sabtu berikutnya)
// sebagai tanggal default saat halaman pertama kali dibuka.
function defaultSaturday() {
  const d = new Date();
  const diff = (6 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  return d.toISOString().slice(0, 10);
}

export default function Piket() {
  const { user } = useAuth();
  const { alert, confirm } = useModal();
  const isAdmin = user?.role === "admin";
  const isPimpinan = user?.role === "pimpinan";

  const [tanggal, setTanggal] = useState(defaultSaturday());
  const [piket, setPiket] = useState([]);
  const [pegawaiList, setPegawaiList] = useState([]);
  const [loading, setLoading] = useState(true);
  // Pagination & pencarian server-side pada endpoint /piket (params
  // `search`, `page`, `limit` - lihat piket.controller.js). Dropdown assign
  // tetap memuat semua pegawai aktif terpisah dari pencarian tabel.
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  // Draft multi-pilih: pegawai yang dipilih lewat tombol Assign langsung
  // tampil sebagai baris "menunggu konfirmasi" di list utama (di luar modal).
  // Baru dikirim ke backend saat admin menekan tombol Konfirmasi di atas
  // pagination.
  const [form, setForm] = useState({ userId: "" });
  const [draftPegawai, setDraftPegawai] = useState([]);
  const [saving, setSaving] = useState(false);
  // Tukar jadwal piket (admin-mediated): pegawai minta ganti secara lisan ke
  // Admin, Admin catat permintaan -> catat kesediaan pengganti -> keputusan.
  const [swaps, setSwaps] = useState([]);
  const [showSwapModal, setShowSwapModal] = useState(false);
  const [swapTarget, setSwapTarget] = useState(null);
  const [swapForm, setSwapForm] = useState({ replacementUserId: "" });
  const [swapSaving, setSwapSaving] = useState(false);
  const [swapBusyId, setSwapBusyId] = useState(null);
  // Panel "Jadwal Bergilir" (cycle) tidak ditampilkan permanen: halaman utama
  // Piket fokus ke jadwal tanggal yang dipilih, sedangkan konfigurasi giliran
  // dibuka lewat tombol supaya tidak menambah beban visual.
  const [showRotation, setShowRotation] = useState(false);

  // Penomoran request: mencegah response lama menimpa data yang lebih baru.
  const requestSeq = useRef(0);

  const loadData = async () => {
    const current = ++requestSeq.current;
    setLoading(true);
    try {
      const pegawaiReq = isAdmin
        ? api.get("/users", { params: { role: "pegawai", limit: 100 } })
        : null;
      const swapReq = isAdmin
        ? api.get("/piket/swaps", { params: { start: tanggal, end: tanggal } })
        : null;
      const [piketRes, pegawaiRes, swapRes] = await Promise.all([
        api.get("/piket", {
          params: {
            start: tanggal,
            end: tanggal,
            search: search || undefined,
            page,
            limit: PAGE_SIZE,
          },
        }),
        pegawaiReq,
        swapReq,
      ]);
      if (current !== requestSeq.current) return; // response sudah basi
      setPiket(piketRes.data.data);
      setTotal(piketRes.data.meta?.total ?? piketRes.data.data.length);
      if (pegawaiRes) setPegawaiList(pegawaiRes.data.data);
      if (swapRes) setSwaps(swapRes.data.data);
    } catch (err) {
      if (current !== requestSeq.current) return; // response sudah basi
      await alert(getErrorMessage(err, "Gagal memuat data piket."), {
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

  const openAssign = () => {
    setForm({ userId: "" });
    setShowModal(true);
  };

  // Menambah satu pegawai ke daftar tunggu. Baris pending dirender di list
  // utama, bukan di dalam modal, sehingga modal tetap terbuka untuk menambah
  // beberapa pegawai sekaligus.
  const addDraftPegawai = () => {
    if (!form.userId) return;
    const pegawai = pegawaiList.find((p) => p.id === form.userId);
    if (!pegawai) return;
    if (draftPegawai.some((d) => d.id === pegawai.id)) {
      setForm({ userId: "" });
      return;
    }
    setDraftPegawai([...draftPegawai, pegawai]);
    setForm({ userId: "" });
  };

  const removeDraftPegawai = (id) => {
    setDraftPegawai(draftPegawai.filter((d) => d.id !== id));
  };

  // --- Tukar jadwal piket (admin-mediated, tanpa pengajuan dari mobile) ---
  const ACTIVE_SWAP_STATUSES = ["menunggu_pengganti", "menunggu_admin"];

  // Permintaan tukar yang masih berjalan untuk satu baris jadwal.
  const activeSwapFor = (piketId) =>
    swaps.find(
      (s) =>
        s.piket_schedule_id === piketId &&
        ACTIVE_SWAP_STATUSES.includes(s.status),
    );

  const openSwap = (p) => {
    setSwapTarget(p);
    setSwapForm({ replacementUserId: "" });
    setShowSwapModal(true);
  };

  const handleRequestSwap = async () => {
    if (!swapTarget || !swapForm.replacementUserId || swapSaving) return;
    const pengganti = pegawaiList.find(
      (u) => u.id === swapForm.replacementUserId,
    );
    const confirmed = await confirm(
      `Ajukan tukar piket: ${swapTarget.user?.name} digantikan oleh ${
        pengganti?.name ?? "pegawai pengganti"
      } pada ${swapTarget.tanggal}?\n\nKesediaan pegawai pengganti dicatat Admin di tahap berikutnya.`,
      { title: "Ajukan Tukar Piket", confirmLabel: "Ajukan" },
    );
    if (!confirmed) return;
    setSwapSaving(true);
    try {
      await api.post(`/piket/${swapTarget.id}/swap`, {
        replacementUserId: swapForm.replacementUserId,
      });
      setShowSwapModal(false);
      await loadData();
      await alert(
        'Permintaan tukar dicatat. Tekan "B bersedia" pada baris jadwal setelah pegawai pengganti menyetujui.',
        { title: "Berhasil" },
      );
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal mengajukan tukar piket."), {
        title: "Gagal Mengajukan",
        danger: true,
      });
    } finally {
      setSwapSaving(false);
    }
  };

  const handleMarkAgreed = async (swapId) => {
    const confirmed = await confirm(
      "Catat bahwa pegawai pengganti sudah bersedia menggantikan?",
      { title: "Kesediaan Pengganti", confirmLabel: "Ya, Bersedia" },
    );
    if (!confirmed) return;
    setSwapBusyId(swapId);
    try {
      await api.put(`/piket/swaps/${swapId}/agree`);
      await loadData();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal mencatat kesediaan."), {
        title: "Gagal",
        danger: true,
      });
    } finally {
      setSwapBusyId(null);
    }
  };

  const handleSwapDecision = async (swapId, decision) => {
    const approved = decision === "approved";
    const confirmed = await confirm(
      approved
        ? "Setujui tukar piket ini? Jadwal akan dialihkan ke pegawai pengganti dan notifikasi dikirim otomatis."
        : "Tolak permintaan tukar piket ini?",
      {
        title: approved ? "Setujui Tukar" : "Tolak Tukar",
        confirmLabel: approved ? "Setujui" : "Tolak",
        danger: !approved,
      },
    );
    if (!confirmed) return;
    setSwapBusyId(swapId);
    try {
      await api.put(`/piket/swaps/${swapId}/decision`, { decision });
      await loadData();
      await alert(
        approved
          ? "Tukar piket disetujui. Jadwal dialihkan dan notifikasi dikirim ke kedua pegawai."
          : "Permintaan tukar piket ditolak.",
        { title: approved ? "Disetujui" : "Ditolak" },
      );
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal memproses keputusan tukar."), {
        title: "Gagal",
        danger: true,
      });
    } finally {
      setSwapBusyId(null);
    }
  };

  const handleCancelSwap = async (swapId) => {
    const confirmed = await confirm("Batalkan permintaan tukar piket ini?", {
      title: "Batalkan Tukar",
      confirmLabel: "Batalkan",
      danger: true,
    });
    if (!confirmed) return;
    setSwapBusyId(swapId);
    try {
      await api.delete(`/piket/swaps/${swapId}`);
      await loadData();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal membatalkan tukar."), {
        title: "Gagal",
        danger: true,
      });
    } finally {
      setSwapBusyId(null);
    }
  };

  // Aksi tukar pada satu baris jadwal: tombol "Tukar" kalau belum ada
  // permintaan, atau kontrol status sesuai tahapnya.
  const renderSwapActions = (p) => {
    const swap = activeSwapFor(p.id);
    if (!swap) {
      return (
        <Button variant="row" size="xs" onClick={() => openSwap(p)}>
          <i
            className="fa-solid fa-right-left text-[11px]"
            aria-hidden="true"
          ></i>
          Tukar
        </Button>
      );
    }
    const namaPengganti = swap.replacement?.name ?? "pengganti";
    const busy = swapBusyId === swap.id;
    return (
      <div className="flex items-center gap-1.5 justify-end flex-wrap">
        <StatusBadge tone="warning" dot={false}>
          <i
            className="fa-solid fa-right-left text-[11px]"
            aria-hidden="true"
          ></i>
          {swap.status === "menunggu_pengganti"
            ? `Tukar → ${namaPengganti} (menunggu kesediaan)`
            : `Tukar → ${namaPengganti} (menunggu Admin)`}
        </StatusBadge>
        {swap.status === "menunggu_pengganti" ? (
          <Button
            variant="secondary"
            size="xs"
            onClick={() => handleMarkAgreed(swap.id)}
            disabled={busy}
          >
            {busy ? "..." : "B bersedia"}
          </Button>
        ) : (
          <>
            <Button
              variant="secondary"
              size="xs"
              onClick={() => handleSwapDecision(swap.id, "approved")}
              disabled={busy}
            >
              Setujui
            </Button>
            <Button
              variant="rowDanger"
              size="xs"
              onClick={() => handleSwapDecision(swap.id, "rejected")}
              disabled={busy}
            >
              Tolak
            </Button>
          </>
        )}
        <button
          type="button"
          onClick={() => handleCancelSwap(swap.id)}
          disabled={busy}
          title="Batalkan permintaan tukar"
          aria-label="Batalkan permintaan tukar"
          className="p-1 rounded-control text-muted hover:text-danger hover:bg-danger/10 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          <i className="fa-solid fa-circle-xmark text-xs" aria-hidden="true"></i>
        </button>
      </div>
    );
  };

  // Skema konfirmasi: pegawai dipilih satu per satu lewat tombol Assign dan
  // tampil sebagai baris pending di list utama -> admin menekan tombol
  // Konfirmasi di atas pagination -> kirim semua userIds sekaligus.
  // Push notifikasi ke akun pegawai dikirim otomatis oleh backend
  // (piket.controller.js#assign) untuk setiap pegawai yang baru ditugaskan,
  // jadi kolom & tombol notifikasi manual sudah tidak diperlukan.
  const handleKonfirmasi = async () => {
    if (draftPegawai.length === 0 || saving) return;
    const dayOfWeek = new Date(`${tanggal}T00:00:00`).getDay();
    if (dayOfWeek !== 6) {
      await alert("Jadwal piket hanya berlaku untuk hari Sabtu.", {
        title: "Tanggal Tidak Valid",
      });
      return;
    }
    const jumlah = draftPegawai.length;
    const namaList = draftPegawai.map((d) => d.name).join(", ");
    const confirmed = await confirm(
      `Konfirmasi ${jumlah} pegawai sebagai piket pada ${tanggal}?\n\n${namaList}\n\nNotifikasi akan otomatis dikirim ke akun masing-masing pegawai.`,
      { title: "Konfirmasi Jadwal Piket", confirmLabel: "Ya, Konfirmasi" },
    );
    if (!confirmed) return;
    setSaving(true);
    try {
      await api.post("/piket", {
        tanggal,
        userIds: draftPegawai.map((d) => d.id),
      });
      setDraftPegawai([]);
      setShowModal(false);
      await loadData();
      await alert(
        `${jumlah} jadwal piket tersimpan. Notifikasi otomatis dikirim ke akun pegawai.`,
        { title: "Berhasil" },
      );
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal menyimpan jadwal piket."), {
        title: "Gagal Menyimpan",
        danger: true,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleHapus = async (id) => {
    const confirmed = await confirm("Hapus jadwal piket ini?", {
      title: "Hapus Jadwal Piket",
      confirmLabel: "Hapus",
      danger: true,
    });
    if (!confirmed) return;
    try {
      await api.delete(`/piket/${id}`);
      await loadData();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal menghapus jadwal piket."), {
        title: "Gagal Menghapus",
        danger: true,
      });
    }
  };

  const isEmpty = piket.length === 0 && draftPegawai.length === 0;

  // Baris tabel/kartu: jadwal tersimpan + draft yang menunggu konfirmasi.
  const rows = [
    ...piket.map((p) => ({ ...p, type: "piket" })),
    ...draftPegawai.map((d) => ({
      type: "draft",
      draftId: d.id,
      user: d,
      tanggal,
    })),
  ];

  const renderStatusBadge = (row) =>
    row.type === "draft" ? (
      <StatusBadge tone="warning">Menunggu konfirmasi</StatusBadge>
    ) : (
      <StatusBadge tone="success">Terkonfirmasi</StatusBadge>
    );

  const columns = [
    {
      key: "nama",
      header: "Nama",
      mobile: "primary",
      render: (row) => (
        <span className="font-medium text-text break-words">
          {row.user?.name}
        </span>
      ),
    },
    {
      key: "tanggal",
      header: "Tanggal",
      render: (row) => (
        <span className="text-text-2 tabular-nums whitespace-nowrap">
          {row.tanggal}
        </span>
      ),
    },
    {
      key: "status",
      header: "Status",
      mobile: "hidden",
      className: "whitespace-nowrap",
      render: renderStatusBadge,
    },
    ...(isAdmin
      ? [
          {
            key: "aksi",
            header: "",
            mobile: "hidden",
            className: "text-right whitespace-nowrap",
            render: (row) =>
              row.type === "draft" ? (
                <Button
                  variant="row"
                  size="xs"
                  onClick={() => removeDraftPegawai(row.draftId)}
                >
                  Batalkan
                </Button>
              ) : (
                <div className="flex items-center gap-1 justify-end flex-wrap">
                  {renderSwapActions(row)}
                  <Button
                    variant="rowDanger"
                    size="xs"
                    onClick={() => handleHapus(row.id)}
                  >
                    Hapus
                  </Button>
                </div>
              ),
          },
        ]
      : []),
  ];

  const renderMobileRow = (row) => (
    <div className="flex flex-col gap-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-text break-words">
          {row.user?.name}
        </div>
        <div className="mt-0.5 flex items-center gap-1.5 text-xs text-text-2">
          <i
            className="fa-solid fa-calendar-days text-muted"
            aria-hidden="true"
          ></i>
          <span className="tabular-nums">{row.tanggal}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
        {renderStatusBadge(row)}
        {isAdmin && (
          <div className="flex flex-wrap items-center justify-end gap-1.5 ml-auto">
            {row.type === "draft" ? (
              <Button
                variant="row"
                size="xs"
                onClick={() => removeDraftPegawai(row.draftId)}
              >
                Batalkan
              </Button>
            ) : (
              <>
                {renderSwapActions(row)}
                <Button
                  variant="rowDanger"
                  size="xs"
                  onClick={() => handleHapus(row.id)}
                >
                  Hapus
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col bg-background min-h-screen min-w-0">
      <Topbar title="Piket" />
      <div className="p-4 md:p-6 flex flex-col gap-4 md:gap-5 min-w-0">
        <div className="flex flex-col xl:flex-row xl:items-end xl:justify-between gap-4">
          <div className="w-full xl:w-auto">
            <div className="text-xs font-medium text-text-2 mb-1.5">
              Jadwal Piket (Sabtu)
            </div>
            <SaturdayPicker
              value={tanggal}
              onChange={(v) => {
                setTanggal(v);
                setPage(1); // tanggal baru -> mulai dari halaman pertama
                setDraftPegawai([]); // baris pending terikat tanggal, jangan dibawa
              }}
            />
          </div>
          {/* flex-wrap: tombol "Atur Jadwal Bergilir" di samping pencarian +
              Assign bisa lebih lebar dari layar sempit. */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap gap-3 w-full xl:w-auto">
            {/* Pencarian nama pegawai (server-side, debounce 400ms) */}
            <div className="flex items-center gap-2 h-9 bg-surface border border-border rounded-control px-3 focus-within:border-primary w-full sm:w-64">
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
                placeholder="Cari nama pegawai..."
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

            {(isAdmin || isPimpinan) && (
              <Button
                variant="secondary"
                onClick={() => setShowRotation((v) => !v)}
                aria-expanded={showRotation}
                aria-controls="piket-rotation-panel"
                className="w-full sm:w-auto"
              >
                <i
                  className={`fa-solid ${
                    showRotation ? "fa-chevron-up" : "fa-arrows-rotate"
                  }`}
                  aria-hidden="true"
                ></i>
                {showRotation ? "Tutup Jadwal Bergilir" : "Atur Jadwal Bergilir"}
              </Button>
            )}

            {isAdmin && (
              <Button
                onClick={openAssign}
                className="w-full sm:w-auto"
              >
                <i className="fa-solid fa-user-plus" aria-hidden="true"></i>
                Assign Piket
              </Button>
            )}
          </div>
        </div>

        {/* Giliran (cycle) piket: daftar pegawai berurut yang bergiliran
            otomatis tiap Sabtu. Disembunyikan secara default dan dibuka lewat
            tombol "Atur Jadwal Bergilir". Admin bisa mengubah; Pimpinan hanya
            melihat. Dihapus dari DOM saat tertutup supaya tidak memuat data
            giliran yang belum dibutuhkan. */}
        {showRotation && (isAdmin || isPimpinan) && (
          <div id="piket-rotation-panel">
            <PiketRotationCard canEdit={isAdmin} />
          </div>
        )}

        {loading ? (
          <Panel>
            <p className="py-2 text-center text-sm text-text-2">
              Memuat data...
            </p>
          </Panel>
        ) : isEmpty ? (
          <Panel>
            <div className="py-4 text-center">
              <i
                className={`fa-solid ${
                  search ? "fa-magnifying-glass" : "fa-broom"
                } text-2xl text-muted/60 mb-2`}
                aria-hidden="true"
              ></i>
              <p className="text-sm text-text-2">
                {search
                  ? `Tidak ada jadwal piket untuk "${search}" pada tanggal ini.`
                  : "Belum ada jadwal piket pada tanggal ini."}
              </p>
            </div>
          </Panel>
        ) : (
          <Panel bodyClassName="">
            <Table
              columns={columns}
              rows={rows}
              rowKey={(row) =>
                row.type === "draft" ? `draft-${row.draftId}` : row.id
              }
              renderMobileRow={renderMobileRow}
              cardBreakpoint="lg"
            />

            {/* Tombol Konfirmasi - di luar komponen Assign, tepat di atas
                deretan nomor halaman. Notifikasi dikirim otomatis backend
                saat tombol ini ditekan. */}
            {/* Tombol Konfirmasi selalu tampil untuk admin (walau sudah
                dikonfirmasi) - nonaktif saat tidak ada pegawai pending. */}
            {isAdmin && (
              <div className="flex justify-end px-4 sm:px-5 py-3 border-t border-border">
                <Button
                  variant="secondary"
                  onClick={handleKonfirmasi}
                  disabled={draftPegawai.length === 0 || saving}
                >
                  <i
                    className="fa-solid fa-check-to-slot"
                    aria-hidden="true"
                  ></i>
                  {saving
                    ? "Menyimpan..."
                    : `Konfirmasi Piket (${draftPegawai.length})`}
                </Button>
              </div>
            )}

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

      {isAdmin && showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h2 className="text-lg font-extrabold text-gray-800 mb-1">
              Assign Piket ({tanggal})
            </h2>
            <p className="text-xs font-semibold text-gray-500 mb-4">
              Pegawai yang ditambahkan muncul di list jadwal piket sebagai
              baris &ldquo;menunggu konfirmasi&rdquo;.
            </p>
            <div className="flex flex-col gap-3">
              <div className="flex gap-2">
                <select
                  value={form.userId}
                  onChange={(e) => setForm({ ...form, userId: e.target.value })}
                  className="flex-1 min-w-0 px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-400"
                >
                  <option value="">Pilih Pegawai</option>
                  {pegawaiList.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button
                  onClick={addDraftPegawai}
                  disabled={!form.userId}
                  className="px-4 py-2.5 rounded-xl text-white font-bold text-sm hover:opacity-90 disabled:opacity-40 shrink-0"
                  style={{ backgroundColor: "#1a7a1a" }}
                >
                  <i className="fa-solid fa-plus"></i>
                </button>
              </div>

              {draftPegawai.length > 0 && (
                <p className="text-xs font-bold text-amber-700 bg-amber-50 border border-amber-100 rounded-xl px-3 py-2">
                  {draftPegawai.length} pegawai menunggu konfirmasi di list.
                  Tutup modal lalu tekan tombol Konfirmasi Piket.
                </p>
              )}
            </div>
            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setShowModal(false)}
                className="flex-1 py-2.5 rounded-xl text-gray-600 font-bold text-sm bg-gray-100 hover:bg-gray-200"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal ajukan tukar jadwal piket */}
      {isAdmin && showSwapModal && swapTarget && (
        <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl">
            <h2 className="text-lg font-extrabold text-gray-800 mb-1">
              Ajukan Tukar Piket
            </h2>
            <div className="text-xs font-semibold text-gray-500 mb-4 flex flex-col gap-1">
              <span>
                <i className="fa-solid fa-user text-gray-400 mr-1.5"></i>
                {swapTarget.user?.name} · {swapTarget.tanggal}
              </span>
              <span>
                Pegawai pengganti menyetujui secara lisan ke Admin, lalu Admin
                mencatat kesediaannya sebelum keputusan akhir.
              </span>
            </div>
            <select
              value={swapForm.replacementUserId}
              onChange={(e) =>
                setSwapForm({ replacementUserId: e.target.value })
              }
              className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-400"
            >
              <option value="">Pilih Pegawai Pengganti</option>
              {pegawaiList
                .filter(
                  (u) =>
                    u.id !== swapTarget.user?.id &&
                    !piket.some((p) => p.user?.id === u.id),
                )
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
            <div className="flex gap-3 mt-5">
              <button
                onClick={handleRequestSwap}
                disabled={!swapForm.replacementUserId || swapSaving}
                className="flex-1 py-2.5 rounded-xl text-white font-bold text-sm hover:opacity-90 disabled:opacity-40"
                style={{ backgroundColor: "#1a7a1a" }}
              >
                {swapSaving ? "Mengajukan..." : "Ajukan Tukar"}
              </button>
              <button
                onClick={() => setShowSwapModal(false)}
                className="flex-1 py-2.5 rounded-xl text-gray-600 font-bold text-sm bg-gray-100 hover:bg-gray-200"
              >
                Batal
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
