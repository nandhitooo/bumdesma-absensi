import { useCallback, useState } from "react";
import { ModalContext } from "./useModal";
import Button from "../components/Button";

// Menampilkan popup modal (bukan browser alert()/confirm() bawaan) di atas
// seluruh halaman. alert() mengembalikan Promise<void> yang selesai saat
// tombol OK ditekan; confirm() mengembalikan Promise<boolean> (true jika
// pengguna menekan tombol konfirmasi, false jika Batal/menutup modal).
export function ModalProvider({ children }) {
  const [modal, setModal] = useState(null);

  const alert = useCallback((message, options = {}) => {
    return new Promise((resolve) => {
      setModal({
        type: "alert",
        title: options.title || "Informasi",
        message,
        confirmLabel: options.confirmLabel || "OK",
        danger: options.danger || false,
        resolve,
      });
    });
  }, []);

  const confirm = useCallback((message, options = {}) => {
    return new Promise((resolve) => {
      setModal({
        type: "confirm",
        title: options.title || "Konfirmasi",
        message,
        confirmLabel: options.confirmLabel || "Ya",
        cancelLabel: options.cancelLabel || "Batal",
        danger: options.danger ?? false,
        resolve,
      });
    });
  }, []);

  const handleConfirm = () => {
    modal?.resolve?.(true);
    setModal(null);
  };

  const handleCancel = () => {
    modal?.resolve?.(false);
    setModal(null);
  };

  return (
    <ModalContext.Provider value={{ alert, confirm }}>
      {children}
      {modal && (
        <AppModal
          type={modal.type}
          title={modal.title}
          message={modal.message}
          confirmLabel={modal.confirmLabel}
          cancelLabel={modal.cancelLabel}
          danger={modal.danger}
          onConfirm={handleConfirm}
          onCancel={handleCancel}
        />
      )}
    </ModalContext.Provider>
  );
}

function AppModal({
  type,
  title,
  message,
  confirmLabel,
  cancelLabel,
  danger,
  onConfirm,
  onCancel,
}) {
  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/40 px-4"
      onClick={type === "alert" ? onConfirm : undefined}
    >
      <div
        className="w-full max-w-sm rounded-panel border border-border bg-surface p-5 shadow-overlay"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-2 flex items-center gap-2">
          <i
            className={`fa-solid ${
              danger
                ? "fa-triangle-exclamation text-danger"
                : "fa-circle-info text-text-2"
            }`}
            aria-hidden="true"
          ></i>
          <h2 className="text-base font-semibold text-text">{title}</h2>
        </div>
        <p className="mb-6 whitespace-pre-line text-sm text-text-2">
          {message}
        </p>
        <div className="flex gap-2">
          {type === "confirm" && (
            <Button
              variant="secondary"
              onClick={onCancel}
              className="flex-1"
            >
              {cancelLabel}
            </Button>
          )}
          <Button
            variant={danger ? "danger" : "primary"}
            onClick={onConfirm}
            autoFocus
            className="flex-1"
          >
            {confirmLabel}
          </Button>
        </div>
      </div>
    </div>
  );
}
