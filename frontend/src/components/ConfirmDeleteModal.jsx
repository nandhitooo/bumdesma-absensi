import { useState } from "react";
import Button from "./Button";

export default function ConfirmDeleteModal({
  title = "Konfirmasi Hapus",
  message,
  confirmText,
  onCancel,
  onConfirm,
  loading = false,
}) {
  const [typed, setTyped] = useState("");
  const matched = typed.trim() === confirmText;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div className="w-full max-w-sm rounded-panel border border-border bg-surface p-5 shadow-overlay">
        <div className="mb-2 flex items-center gap-2">
          <i
            className="fa-solid fa-triangle-exclamation text-danger"
            aria-hidden="true"
          ></i>
          <h2 className="text-base font-semibold text-text">{title}</h2>
        </div>
        <p className="mb-4 text-sm text-text-2">{message}</p>
        <p className="mb-1.5 text-xs text-text-2">
          Ketik{" "}
          <span className="font-medium text-text">"{confirmText}"</span>{" "}
          untuk konfirmasi:
        </p>
        <input
          autoFocus
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && matched && !loading) onConfirm();
          }}
          className="mb-4 h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary"
          placeholder={confirmText}
          autoComplete="off"
        />
        <div className="flex gap-2">
          <Button
            variant="danger"
            onClick={onConfirm}
            disabled={!matched || loading}
            className="flex-1"
          >
            {loading ? "Menghapus..." : "Hapus Permanen"}
          </Button>
          <Button
            variant="secondary"
            onClick={onCancel}
            disabled={loading}
            className="flex-1"
          >
            Batal
          </Button>
        </div>
      </div>
    </div>
  );
}
