// Komponen pagination reusable untuk tabel/kartu yang datanya diambil dari
// backend dengan pagination server-side (backend mengirim `meta` berisi
// total, page, limit - lihat utils/response.js di backend).
export default function Pagination({ page, limit, total, onPageChange }) {
  const totalPages = Math.max(Math.ceil(total / limit), 1);

  // Cegah crash ketika jumlah data menyusut (mis. setelah hapus di halaman
  // terakhir) dan halaman aktif jadi melebihi total halaman.
  if (page > totalPages && onPageChange) {
    // Dipanggil tanpa render bersih dulu supaya aman dipanggil saat render.
    // setState dalam render dilarang React, jadi pakai microtask.
    Promise.resolve().then(() => onPageChange(totalPages));
  }

  const start = total === 0 ? 0 : (page - 1) * limit + 1;
  const end = Math.min(page * limit, total);

  const getPages = () => {
    const pages = [];
    const maxButtons = 5;
    let from = Math.max(1, page - Math.floor(maxButtons / 2));
    const to = Math.min(totalPages, from + maxButtons - 1);
    from = Math.max(1, to - maxButtons + 1);
    for (let i = from; i <= to; i++) pages.push(i);
    return pages;
  };

  const btnBase =
    "min-w-8 h-8 px-2 rounded-control border text-xs font-medium transition-colors flex items-center justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2 disabled:opacity-40 disabled:cursor-not-allowed";
  const btnIdle =
    "bg-surface border-border text-text-2 hover:bg-background hover:text-text";

  return (
    <div className="flex flex-col sm:flex-row items-center justify-between gap-3 py-3">
      <p className="text-xs text-text-2 tabular-nums">
        Menampilkan {start}–{end} dari {total} data
      </p>
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => onPageChange(page - 1)}
          disabled={page <= 1}
          aria-label="Halaman sebelumnya"
          className={`${btnBase} ${btnIdle}`}
        >
          <i className="fa-solid fa-chevron-left" aria-hidden="true"></i>
        </button>
        {getPages().map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => onPageChange(p)}
            aria-current={p === page ? "page" : undefined}
            className={`${btnBase} ${
              p === page
                ? "bg-primary border-primary text-white"
                : btnIdle
            }`}
          >
            {p}
          </button>
        ))}
        <button
          type="button"
          onClick={() => onPageChange(page + 1)}
          disabled={page >= totalPages}
          aria-label="Halaman berikutnya"
          className={`${btnBase} ${btnIdle}`}
        >
          <i className="fa-solid fa-chevron-right" aria-hidden="true"></i>
        </button>
      </div>
    </div>
  );
}
