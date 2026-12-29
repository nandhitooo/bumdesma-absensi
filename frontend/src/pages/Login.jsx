import { useState } from "react";
import PodoRukunLogo from "../assets/podo-rukun.webp";
import { useAuth } from "../context/useAuth";
import Button from "../components/Button";

export default function Login() {
  const { login } = useAuth();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    const result = await login(username, password);

    setLoading(false);
    if (!result.success) {
      setError(result.message);
    }
    // Jika berhasil, App.jsx otomatis menampilkan dashboard karena `user` di
    // AuthContext sudah terisi. Jika mustChangePassword true, arahkan pengguna
    // ke halaman Pengaturan > Ganti Password setelah masuk.
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="w-full max-w-sm rounded-panel border border-border bg-surface p-6 sm:p-8">
        {/* Logo + Brand */}
        <div className="mb-6 flex flex-col items-center">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center overflow-hidden rounded-control border border-border bg-surface">
              <img
                src={PodoRukunLogo}
                alt="Logo"
                className="h-full w-full object-contain"
                onError={(e) => {
                  e.target.style.display = "none";
                  e.target.parentNode.innerHTML =
                    '<i class="fa-solid fa-leaf text-primary text-xl" aria-hidden="true"></i>';
                }}
              />
            </div>
            <span className="text-xl font-semibold text-primary">
              BUMDESMA
            </span>
          </div>
          <h2 className="mt-4 text-xl font-semibold text-text">Login</h2>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3">
          {error && (
            <div
              role="alert"
              className="rounded-control border border-danger/20 bg-danger/10 px-3 py-2.5 text-sm text-danger"
            >
              {error}
            </div>
          )}
          <input
            type="text"
            placeholder="Username"
            autoComplete="username"
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary"
          />
          <input
            type="password"
            placeholder="Password"
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary"
          />
          <Button type="submit" disabled={loading} className="mt-1 w-full">
            {loading ? "Memproses..." : "Login"}
          </Button>
        </form>
      </div>
    </div>
  );
}
