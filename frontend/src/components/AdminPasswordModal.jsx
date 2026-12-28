import { useState } from "react";
import { getErrorMessage } from "../lib/api";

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
    <div className="fixed inset-0 bg-black bg-opacity-40 flex items-center justify-center z-[60] px-4">
      <form
        onSubmit={handleSubmit}
        className="bg-white rounded-2xl p-6 w-full max-w-sm shadow-2xl"
      >
        <div className="flex items-center gap-2 mb-2">
          <i className="fa-solid fa-shield-halved text-xl text-green-700"></i>
          <h2 className="text-lg font-extrabold text-gray-800">{title}</h2>
        </div>
        <p className="text-sm text-gray-600 font-semibold mb-4 whitespace-pre-line">
          {message}
        </p>
        <label className="text-xs font-bold text-gray-500 mb-1 block">
          Password Admin
        </label>
        <input
          type="password"
          autoFocus
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          placeholder="Masukkan password admin"
          autoComplete="current-password"
          disabled={loading}
          className="w-full px-4 py-2.5 border border-gray-200 rounded-xl text-sm outline-none focus:ring-2 focus:ring-green-400 disabled:bg-gray-50"
        />
        {error && (
          <p className="text-xs font-bold text-red-600 mt-2" role="alert">
            {error}
          </p>
        )}
        <div className="flex gap-3 mt-5">
          <button
            type="submit"
            disabled={loading || !password}
            className="flex-1 py-2.5 rounded-xl text-white font-bold text-sm hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-all"
            style={{ backgroundColor: "#1a7a1a" }}
          >
            {loading ? "Memproses..." : confirmLabel}
          </button>
          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex-1 py-2.5 rounded-xl text-gray-600 font-bold text-sm bg-gray-100 hover:bg-gray-200 disabled:opacity-60"
          >
            Batal
          </button>
        </div>
      </form>
    </div>
  );
}
