import { useState } from "react";
import { getErrorMessage } from "../lib/api";
import Button from "./Button";

// Modal konfirmasi password admin yang reusable. Dipakai sebelum aksi
// konfigurasi sensitif: ubah pengaturan/radius/hari libur/jadwal kerja,
// generate QR Code, restore backup, dan ubah giliran piket.
//
// `onAuthorized(password)` mengirim request dengan field `adminPassword`.
// Kalau request gagal (mis. 403 password salah), lempar error-nya; pesan
// error akan ditampilkan di dalam modal ini dan modal tetap terbuka.
// Kalau sukses, parent yang menutup modal ini (mis. setState false).
export default function AdminPasswordModal({
  title = "Konfirmasi Password Admin",
  message = "Masukkan password akun admin yang sedang login untuk melanjutkan.",
  confirmLabel = "Lanjutkan",
  onCancel,
  onAuthorized,
}) {
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e) => {
    e?.preventDefault();
    if (loading) return;
    if (!password) {
      setError("Password admin wajib diisi.");
      return;
    }
    setLoading(true);
    setError("");
    try {
      await onAuthorized(password);
    } catch (err) {
      setError(
        getErrorMessage(
          err,
          "Password admin salah atau aksi gagal diproses. Coba lagi.",
        ),
      );
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/40 px-4">
      <form
        onSubmit={handleSubmit}
        className="w-full max-w-sm rounded-panel border border-border bg-surface p-5 shadow-overlay"
      >
        <div className="mb-2 flex items-center gap-2">
          <i
            className="fa-solid fa-shield-halved text-text-2"
            aria-hidden="true"
          ></i>
          <h2 className="text-base font-semibold text-text">{title}</h2>
        </div>
        <p className="mb-4 whitespace-pre-line text-sm text-text-2">
          {message}
        </p>
        <label
          htmlFor="admin-password-input"
          className="mb-1 block text-xs font-medium text-text-2"
        >
          Password Admin
        </label>
        <input
          id="admin-password-input"
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Masukkan password admin"
          autoComplete="current-password"
          disabled={loading}
          className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary disabled:bg-background disabled:text-muted"
        />
        {error && (
          <p className="mt-2 text-xs text-danger" role="alert">
            {error}
          </p>
        )}
        <div className="mt-5 flex gap-2">
          <Button
            type="submit"
            disabled={loading || !password}
            className="flex-1"
          >
            {loading ? "Memproses..." : confirmLabel}
          </Button>
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
            className="flex-1"
          >
            Batal
          </Button>
        </div>
      </form>
    </div>
  );
}
