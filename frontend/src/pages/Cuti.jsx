import { useEffect, useRef, useState } from "react";
import Topbar from "../components/Topbar";
import Pagination from "../components/Pagination";
import Button from "../components/Button";
import Panel from "../components/Panel";
import Table from "../components/Table";
import StatusBadge from "../components/StatusBadge";
import api, { getErrorMessage, FILE_BASE_URL } from "../lib/api";
import { useAuth } from "../context/useAuth";
import { useModal } from "../context/useModal";

const PAGE_SIZE = 10;

const STATUS_LABEL = {
  pending: "Menunggu Tinjauan Admin",
  diteruskan: "Menunggu Keputusan Pimpinan",
  approved: "Disetujui",
  rejected: "Ditolak",
};

const STATUS_TONE = {
  pending: "warning",
  diteruskan: "info",
  approved: "success",
  rejected: "danger",
};

const JENIS_LABEL = {
  sakit: "Sakit",
  izin: "Izin",
  cuti: "Cuti",
};

export default function Cuti() {
  const { user } = useAuth();
  const { alert } = useModal();
  const [cuti, setCuti] = useState([]);
  const [loading, setLoading] = useState(true);
  // Pagination server-side + filter status + pencarian nama (params yang
  // didukung GET /leaves - lihat leave.controller.js).
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");

  // Penomoran request: mencegah response lama menimpa data yang lebih baru.
  const requestSeq = useRef(0);

  const loadCuti = async () => {
    const current = ++requestSeq.current;
    setLoading(true);
    try {
      const res = await api.get("/leaves", {
        params: {
          status: statusFilter || undefined,
          search: search || undefined,
          page,
          limit: PAGE_SIZE,
        },
      });
      if (current !== requestSeq.current) return; // response sudah basi
      setCuti(res.data.data);
      setTotal(res.data.meta?.total ?? res.data.data.length);
    } catch (err) {
      if (current !== requestSeq.current) return; // response sudah basi
      await alert(getErrorMessage(err, "Gagal memuat data izin/cuti."), {
        title: "Gagal Memuat Data",
        danger: true,
      });
    } finally {
      if (current === requestSeq.current) setLoading(false);
    }
  };

  useEffect(() => {
    // Microtask: setLoading di dalam loadCuti tidak boleh jalan sinkron di
    // badan effect (rule react-hooks/set-state-in-effect).
    Promise.resolve().then(loadCuti);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, statusFilter, search]);

  // Debounce input pencarian (400ms) sebelum dikirim ke server.
  useEffect(() => {
    const t = setTimeout(() => setSearch(searchInput), 400);
    return () => clearTimeout(t);
  }, [searchInput]);

  const handlePageChange = (p) => setPage(p);

  const handleReview = async (id) => {
    try {
      await api.put(`/leaves/${id}/review`);
      await loadCuti();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal meneruskan pengajuan."), {
        title: "Gagal Meneruskan",
        danger: true,
      });
    }
  };

  const handleDecision = async (id, decision) => {
    try {
      await api.put(`/leaves/${id}/decision`, { decision });
      await loadCuti();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal memberikan keputusan."), {
        title: "Gagal Menyimpan Keputusan",
        danger: true,
      });
    }
  };

  // Badge "menunggu" menghitung item yang relevan untuk role yang sedang
  // login: Admin => pending, Pimpinan => diteruskan (lihat renderActions).
  const actionableCount =
    user?.role === "admin"
      ? cuti.filter((c) => c.status === "pending").length
      : user?.role === "pimpinan"
        ? cuti.filter((c) => c.status === "diteruskan").length
        : 0;

  const renderActions = (c) => {
    if (user?.role === "admin" && c.status === "pending") {
      return (
        <Button variant="row" size="xs" onClick={() => handleReview(c.id)}>
          <i className="fa-solid fa-arrow-right text-[11px]" aria-hidden="true"></i>
          Teruskan
        </Button>
      );
    }
    if (user?.role === "pimpinan" && c.status === "diteruskan") {
      return (
        <div className="flex items-center gap-1 justify-end">
          <Button
            variant="row"
            size="xs"
            onClick={() => handleDecision(c.id, "approved")}
          >
            <i className="fa-solid fa-check text-[11px]" aria-hidden="true"></i>
            Setuju
          </Button>
          <Button
            variant="rowDanger"
            size="xs"
            onClick={() => handleDecision(c.id, "rejected")}
          >
            <i className="fa-solid fa-xmark text-[11px]" aria-hidden="true"></i>
            Tolak
          </Button>
        </div>
      );
    }
    return null;
  };

  const jenisBadge = (jenis) => (
    <span className="inline-flex items-center rounded-control border border-border bg-background px-2 py-0.5 text-xs font-medium text-text-2 whitespace-nowrap">
      {JENIS_LABEL[jenis] || jenis}
    </span>
  );

  const statusBadge = (status) => (
    <StatusBadge tone={STATUS_TONE[status] || "neutral"}>
      {STATUS_LABEL[status] || status}
    </StatusBadge>
  );

  const lampiranLink = (c, emptyLabel) =>
    c.file_lampiran ? (
      <a
        href={`${FILE_BASE_URL}${c.file_lampiran}`}
        target="_blank"
        rel="noopener noreferrer"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-primary hover:underline rounded-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
      >
        <i className="fa-solid fa-paperclip" aria-hidden="true"></i> Lihat File
      </a>
    ) : (
      <span className="text-xs text-text-2">{emptyLabel}</span>
    );

  const columns = [
    {
      key: "nama",
      header: "Nama",
      mobile: "primary",
      render: (c) => (
        <span className="font-medium text-text break-words">
          {c.user?.name}
        </span>
      ),
    },
    {
      key: "jenis",
      header: "Jenis",
      render: (c) => jenisBadge(c.jenis),
    },
    {
      key: "tanggal",
      header: "Tanggal",
      className: "text-text-2 tabular-nums whitespace-nowrap",
      render: (c) => `${c.tanggal_mulai} s/d ${c.tanggal_selesai}`,
    },
    {
      key: "alasan",
      header: "Alasan",
      className: "max-w-xs text-text-2 break-words",
      render: (c) => c.alasan,
    },
    {
      key: "lampiran",
      header: "Lampiran",
      className: "whitespace-nowrap",
      render: (c) => lampiranLink(c, "-"),
    },
    {
      key: "status",
      header: "Status",
      mobile: "hidden",
      className: "whitespace-nowrap",
      render: (c) => statusBadge(c.status),
    },
    {
      key: "aksi",
      header: "",
      mobile: "hidden",
      className: "text-right whitespace-nowrap",
      render: (c) => renderActions(c),
    },
  ];

  const renderMobileRow = (c) => (
    <div className="flex flex-col gap-3">
      <div className="min-w-0">
        <div className="text-sm font-medium text-text break-words">
          {c.user?.name}
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          {jenisBadge(c.jenis)}
          {statusBadge(c.status)}
        </div>
        <div className="mt-2 flex items-center gap-1.5 text-xs text-text-2 tabular-nums">
          <i
            className="fa-solid fa-calendar-days text-muted"
            aria-hidden="true"
          ></i>
          <span className="whitespace-nowrap">
            {c.tanggal_mulai} s/d {c.tanggal_selesai}
          </span>
        </div>
      </div>

      <p className="text-sm text-text-2 break-words">{c.alasan}</p>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-border">
        {lampiranLink(c, "Tanpa lampiran")}
        {renderActions(c)}
      </div>
    </div>
  );

  return (
    <div className="flex-1 flex flex-col bg-background min-h-screen min-w-0">
      <Topbar title="Izin/Cuti" />
      <div className="p-4 md:p-6 flex flex-col gap-4 md:gap-5 min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="inline-flex items-center gap-2 w-fit max-w-full px-3.5 py-2 rounded-control bg-surface border border-border text-xs sm:text-sm text-text-2">
            <span className="font-medium text-text">
              {user?.role === "admin"
                ? "Pengajuan Menunggu Tinjauan"
                : "Pengajuan Menunggu Keputusan"}
            </span>
            {actionableCount > 0 && (
              <span className="inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-danger/10 px-1.5 text-xs font-medium text-danger tabular-nums">
                {actionableCount}
              </span>
            )}
          </div>

          {/* Filter status + pencarian nama (server-side) */}
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex items-center gap-2 h-9 bg-surface border border-border rounded-control px-3 focus-within:border-primary">
              <i
                className="fa-solid fa-filter text-muted text-xs shrink-0"
                aria-hidden="true"
              ></i>
              <select
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1); // filter baru -> mulai dari halaman pertama
                }}
                className="outline-none text-sm text-text bg-transparent min-w-0"
              >
                <option value="">Semua Status</option>
                <option value="pending">Menunggu Tinjauan</option>
                <option value="diteruskan">Menunggu Keputusan</option>
                <option value="approved">Disetujui</option>
                <option value="rejected">Ditolak</option>
              </select>
            </div>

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
          </div>
        </div>

        {loading ? (
          <Panel>
            <p className="py-2 text-center text-sm text-text-2">
              <i className="fa-solid fa-spinner fa-spin mr-2" aria-hidden="true"></i>
              Memuat data...
            </p>
          </Panel>
        ) : cuti.length === 0 ? (
          <Panel>
            <div className="py-4 text-center">
              <i
                className={`fa-solid ${
                  search || statusFilter ? "fa-magnifying-glass" : "fa-inbox"
                } text-2xl text-muted/60 mb-2`}
                aria-hidden="true"
              ></i>
              <p className="text-sm text-text-2">
                {search || statusFilter
                  ? "Tidak ada pengajuan yang cocok dengan filter."
                  : "Belum ada pengajuan izin/cuti."}
              </p>
            </div>
          </Panel>
        ) : (
          <Panel bodyClassName="">
            <Table
              columns={columns}
              rows={cuti}
              rowKey={(c) => c.id}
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
    </div>
  );
}
