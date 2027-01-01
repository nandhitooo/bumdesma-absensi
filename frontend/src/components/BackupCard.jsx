import { useCallback, useEffect, useRef, useState } from "react";
import api, { getErrorMessage } from "../lib/api";
import { todayISO } from "../lib/wib";
import { useAuth } from "../context/useAuth";
import { useModal } from "../context/useModal";
import AdminPasswordModal from "./AdminPasswordModal";
import Panel from "./Panel";
import Button from "./Button";

const TABLE_LABELS = {
  admin_accounts: "Akun Admin/Pimpinan",
  users: "Pegawai",
  work_schedules: "Jadwal Kerja",
  system_settings: "Parameter Sistem",
  qr_codes: "QR Code",
  attendances: "Absensi",
  leaves: "Izin/Cuti",
  piket_schedules: "Jadwal Piket",
  piket_swaps: "Tukar Jadwal Piket",
  notifications: "Notifikasi",
  push_tokens: "Push Token",
  activity_logs: "Log Aktivitas",
};

// Card backup data sistem (admin saja). Menampilkan ringkasan jumlah baris
// per tabel (GET /api/backup/stats) dan tombol unduh backup JSON lengkap
// (GET /api/backup/export, respons = file attachment).
export default function BackupCard() {
  const { user } = useAuth();
  const { alert } = useModal();
  const isAdmin = user?.role === "admin";

  const [stats, setStats] = useState(null);
  // Pimpinan tidak memuat statistik sama sekali, jadi status loading langsung
  // false — supaya effect di bawah tidak perlu memanggil setState sinkron.
  const [loading, setLoading] = useState(isAdmin);
  const [downloading, setDownloading] = useState(false);
  const [downloadingZip, setDownloadingZip] = useState(false);

  // Restore: file terpilih + teks konfirmasi (harus persis "RESTORE").
  const [restoreFile, setRestoreFile] = useState(null);
  const [restoreConfirm, setRestoreConfirm] = useState("");
  const [askPassword, setAskPassword] = useState(false);
  const fileInputRef = useRef(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    try {
      const res = await api.get("/backup/stats");
      setStats(res.data.data.tables);
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal memuat ringkasan backup."), {
        title: "Gagal Memuat Data",
        danger: true,
      });
    } finally {
      setLoading(false);
    }
  }, [alert]);

  useEffect(() => {
    if (!isAdmin) return undefined;
    // Defer ke microtask agar setState di dalam loadStats tidak terjadi
    // sinkron di badan effect (react-hooks/set-state-in-effect).
    let cancelled = false;
    Promise.resolve().then(() => {
      if (!cancelled) loadStats();
    });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, loadStats]);

  const handlePickRestoreFile = (e) => {
    const f = e.target.files?.[0] || null;
    setRestoreFile(f);
    setRestoreConfirm("");
  };

  const clearRestoreForm = () => {
    setRestoreFile(null);
    setRestoreConfirm("");
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleRestore = async () => {
    if (!restoreFile) {
      await alert("Pilih file backup ZIP atau JSON terlebih dahulu.", {
        title: "File Belum Dipilih",
      });
      return;
    }
    if (restoreConfirm.trim().toUpperCase() !== "RESTORE") {
      await alert('Ketik "RESTORE" pada kolom konfirmasi untuk melanjutkan.', {
        title: "Konfirmasi Diperlukan",
      });
      return;
    }

    setAskPassword(true);
  };

  const handleAuthorizedRestore = async (adminPassword) => {
    const fd = new FormData();
    fd.append("file", restoreFile);
    fd.append("confirm", restoreConfirm.trim().toUpperCase());
    fd.append("adminPassword", adminPassword);
    const res = await api.post("/backup/restore", fd, {
      headers: { "Content-Type": "multipart/form-data" },
    });
    setAskPassword(false);
    // Tabel yang tidak ada di file backup tidak ikut di-restore. Tampilkan
    // supaya file lama (mis. tanpa `piket_swaps`) tidak lewat tanpa disadari.
    const missingTables = res.data?.data?.missing_tables || [];
    const restoredUploads = res.data?.data?.restored_uploads || 0;
    const failedUploads = res.data?.data?.failed_uploads || [];
    const uploadInfo =
      restoredUploads > 0 ? ` ${restoredUploads} file upload ikut dipulihkan.` : "";
    if (missingTables.length > 0) {
      await alert(
        `Restore berhasil, namun file backup tidak memuat ${missingTables.length} tabel: ` +
          `${missingTables.join(", ")}. Tabel tersebut tidak ikut dipulihkan - ` +
          "unduh ulang backup dari versi terbaru agar seluruh data tercakup." +
          uploadInfo,
        { title: "Restore Sebagian", danger: true },
      );
    } else if (failedUploads.length > 0) {
      await alert(
        `Restore data berhasil, tetapi ${failedUploads.length} file upload gagal ` +
          "ditulis ke folder uploads. Periksa izin tulis folder uploads di server.",
        { title: "Restore Sebagian", danger: true },
      );
    } else {
      await alert(
        (res.data.message || "Restore data berhasil.") + uploadInfo,
        { title: "Restore Berhasil" },
      );
    }
    clearRestoreForm();
    await loadStats();
  };

  // Unduh backup lengkap dalam arsip ZIP: semua tabel database + semua file
  // upload + manifest.json. Endpoint: GET /api/backup/export-zip.
  const handleDownloadZip = async () => {
    setDownloadingZip(true);
    try {
      const res = await api.get("/backup/export-zip", {
        responseType: "blob",
      });

      const disposition = res.headers?.["content-disposition"] || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const fileName = match
        ? match[1]
        : `backup-bumdesma-${todayISO().replaceAll("-", "")}.zip`;

      const url = window.URL.createObjectURL(
        new Blob([res.data], { type: "application/zip" }),
      );
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal mengunduh backup ZIP."), {
        title: "Gagal Mengunduh",
        danger: true,
      });
    } finally {
      setDownloadingZip(false);
    }
  };

  const handleDownload = async () => {
    setDownloading(true);
    try {
      // responseType blob: axios menyimpan file attachment utuh, bukan JSON
      // yang di-parse (endpoint /export mengembalikan file, bukan envelope
      // { success, data } seperti endpoint lain).
      const res = await api.get("/backup/export", {
        responseType: "blob",
      });

      // Ambil nama file dari header Content-Disposition (fallback nama default).
      const disposition = res.headers?.["content-disposition"] || "";
      const match = disposition.match(/filename="([^"]+)"/);
      const fileName = match
        ? match[1]
        : `backup-bumdesma-${todayISO()}.json`;

      const url = window.URL.createObjectURL(new Blob([res.data]));
      const link = document.createElement("a");
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal mengunduh backup data."), {
        title: "Gagal Mengunduh",
        danger: true,
      });
    } finally {
      setDownloading(false);
    }
  };

  if (!isAdmin) return null; // Pimpinan tidak melihat card ini

  const totalRows = stats
    ? Object.values(stats).reduce((a, b) => a + b, 0)
    : 0;

  return (
    <Panel title="Backup Data" bodyClassName="p-4 sm:p-5 flex flex-col gap-4">
      <p className="text-sm text-text-2">
        Unduh salinan seluruh data sistem (semua tabel database + semua file
        upload + manifest.json) dalam satu file ZIP. Simpan file di tempat aman
        - file berisi data sensitif termasuk password (ter-hash). Backup JSON
        lama tetap tersedia.
      </p>

      {loading ? (
        <div className="text-sm text-text-2">
          <i className="fa-solid fa-spinner fa-spin mr-2" aria-hidden="true"></i>
          Memuat ringkasan data...
        </div>
      ) : stats ? (
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
          {Object.entries(stats).map(([table, count]) => (
            <div
              key={table}
              className="rounded-control border border-border bg-background px-3 py-2"
            >
              <div className="truncate text-xs text-text-2">
                {TABLE_LABELS[table] || table}
              </div>
              <div className="text-base font-semibold text-text tabular-nums">
                {count.toLocaleString("id-ID")}
              </div>
            </div>
          ))}
          <div className="rounded-control border border-border bg-background px-3 py-2">
            <div className="truncate text-xs text-text-2">Total Baris</div>
            <div className="text-base font-semibold text-text tabular-nums">
              {totalRows.toLocaleString("id-ID")}
            </div>
          </div>
        </div>
      ) : null}

      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="secondary"
          size="sm"
          onClick={handleDownloadZip}
          disabled={downloadingZip || loading}
        >
          <i
            className={`fa-solid ${
              downloadingZip ? "fa-spinner fa-spin" : "fa-file-zipper"
            }`}
            aria-hidden="true"
          ></i>
          {downloadingZip ? "Menyiapkan backup..." : "Unduh Backup ZIP"}
        </Button>
        <Button
          variant="secondary"
          size="sm"
          onClick={handleDownload}
          disabled={downloading || loading}
        >
          <i
            className={`fa-solid ${
              downloading ? "fa-spinner fa-spin" : "fa-download"
            }`}
            aria-hidden="true"
          ></i>
          {downloading ? "Menyiapkan backup..." : "Unduh Backup JSON"}
        </Button>
        <Button variant="ghost" size="sm" onClick={loadStats} disabled={loading}>
          <i className="fa-solid fa-rotate" aria-hidden="true"></i> Segarkan
        </Button>
      </div>

      {/* Restore dari file backup */}
      <div className="border-t border-border pt-4">
        <div className="text-sm font-semibold text-text">Restore Data</div>
        <p className="mb-3 mt-1 text-sm text-text-2">
          Unggah file backup ZIP (database + upload) atau JSON untuk memulihkan
          data. Seluruh data yang ada sekarang akan dihapus dan diganti isi file
          backup. File upload dari arsip ZIP ditulis kembali ke folder uploads.
        </p>

        <div className="flex flex-col gap-2 lg:flex-row lg:flex-wrap lg:items-center">
          <input
            ref={fileInputRef}
            type="file"
            accept="application/zip,application/json,.zip,.json"
            onChange={handlePickRestoreFile}
            className="text-xs text-text-2 file:mr-3 file:h-8 file:cursor-pointer file:rounded-control file:border file:border-border file:bg-surface file:px-2.5 file:text-xs file:font-medium file:text-text hover:file:bg-background"
          />
          <input
            value={restoreConfirm}
            onChange={(e) => setRestoreConfirm(e.target.value)}
            placeholder='Ketik "RESTORE" untuk konfirmasi'
            disabled={!restoreFile || askPassword}
            className="h-9 rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary disabled:bg-background disabled:text-muted lg:w-64"
          />
          <Button
            variant="danger"
            size="sm"
            onClick={handleRestore}
            disabled={!restoreFile || askPassword}
          >
            <i
              className="fa-solid fa-rotate-left"
              aria-hidden="true"
            ></i>
            {askPassword ? "Menunggu Konfirmasi..." : "Restore Sekarang"}
          </Button>
          {restoreFile && !askPassword && (
            <Button variant="ghost" size="sm" onClick={clearRestoreForm}>
              Batal
            </Button>
          )}
        </div>
        {restoreFile && (
          <p className="mt-2 text-xs text-text-2">
            File terpilih: {restoreFile.name} (
            {(restoreFile.size / 1024).toFixed(1)} KB)
          </p>
        )}
      </div>
      {askPassword && (
        <AdminPasswordModal
          message="Masukkan password admin untuk melakukan restore data. Seluruh data yang ada sekarang akan dihapus dan diganti isi file backup."
          confirmLabel="Restore Sekarang"
          onCancel={() => setAskPassword(false)}
          onAuthorized={handleAuthorizedRestore}
        />
      )}
    </Panel>
  );
}
