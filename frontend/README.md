# 🏢 BUMDESMA — Sistem Absensi (Website Admin & Pimpinan)

Aplikasi web untuk Admin & Pimpinan BUMDESMA (Badan Usaha Milik Desa
Bersama) mengelola absensi pegawai. Dibangun dengan **React + Vite +
Tailwind CSS**, terhubung ke REST API `backend`. Aplikasi mobile pegawai
**E-Absensi** (Flutter) dikelola di repositori terpisah dan memakai API yang
sama.

> **Bagian dari monorepo.** Folder ini adalah salah satu workspace npm di
> monorepo yang sama dengan `backend`. Dependency di-install **sekali di root**
> (satu `node_modules`, satu `package-lock.json`), dan frontend dijalankan
> lewat script root `npm run dev:frontend` / `npm run dev:all`. Panduan
> lengkap: lihat `README.md` di root monorepo.

---

## 🚀 Teknologi

- **React 19** + **Vite 8** (code-splitting per halaman via `React.lazy`)
- **Tailwind CSS 3**
- **Font Awesome 6** (ikon, via CDN di `index.html`)
- **Google Fonts** — Nunito
- **axios** — HTTP client ke backend, interceptor JWT + single-flight refresh token
- **Context API** — `AuthContext` (sesi & role) dan `ModalContext` (dialog/konfirmasi)

---

## ✨ Fitur

| Halaman       | Deskripsi |
| ------------- | --- |
| 🔐 Login      | Autentikasi Admin/Pimpinan (**username** + password), sesi disimpan di `localStorage` dan diperbarui otomatis lewat refresh token |
| 📊 Dashboard  | Statistik kehadiran hari ini (total pegawai, hadir, terlambat, belum absen, izin/cuti, lembur) & daftar aktivitas absensi |
| 👥 Pegawai    | Daftar & pencarian pegawai (semua role bisa lihat); Admin dapat tambah/edit/hapus, aktif/nonaktifkan, pagination server-side |
| 📋 Absensi    | Monitoring absensi harian (filter tanggal, status, pencarian), Admin dapat menambah data manual dan mengoreksi absensi |
| 🧹 Piket      | Jadwal piket Sabtu, assign multi-pegawai dengan konfirmasi massal, notifikasi otomatis, tukar jadwal (mediasi Admin), dan panel giliran piket otomatis |
| 📅 Izin/Cuti  | Filter status/pencarian, Admin meneruskan pengajuan, Pimpinan menyetujui/menolak, lihat lampiran surat |
| 📈 Laporan    | Rekap harian, mingguan, bulanan, dan tahunan; export **PDF** atau **Spreadsheet (XLSX)** |
| ⚙️ Pengaturan | Info radius/koordinat kantor, peta lokasi, jam kerja, QR Code absensi, hari libur nasional, ganti password/username, backup/restore, dan log aktivitas |

> Pegawai **tidak** login lewat website ini — mereka memakai aplikasi mobile
> E-Absensi (NIP + password). Website ini khusus untuk Admin & Pimpinan.

### Hak akses singkat

| Fitur | Admin | Pimpinan |
| --- | --- | --- |
| Lihat Dashboard, Pegawai, Absensi, Piket, Izin/Cuti, Laporan, Pengaturan | ✅ | ✅ |
| Tambah/edit/hapus/aktifkan pegawai | ✅ | ❌ |
| Tambah/koreksi absensi manual | ✅ | ❌ |
| Assign piket, kelola tukar jadwal, atur giliran piket | ✅ | ❌ |
| Teruskan pengajuan izin/cuti | ✅ | ❌ |
| Setujui/tolak pengajuan izin/cuti | ❌ | ✅ |
| Ubah lokasi, radius, QR Code, hari libur, jam kerja | ✅ | ❌ |
| Ganti password & username sendiri | ✅ | ✅ |
| Backup/restore data & lihat log aktivitas | ✅ | ❌ |

---

## 🛠️ Cara Menjalankan

### Prasyarat
- Node.js >= 18
- npm (repo ini memakai **npm workspaces** — jangan pakai yarn/pnpm)
- `backend` sudah berjalan (default `http://localhost:5000`)

### Instalasi (dari root monorepo)

Frontend adalah salah satu workspace, jadi dependency **di-install sekali di
root monorepo**, bukan di dalam folder ini:

```bash
cd ..                                                   # root monorepo
npm install                                             # dependency frontend + backend -> satu node_modules di root
cp frontend/.env.example frontend/.env
# sesuaikan VITE_API_BASE_URL di frontend/.env jika backend tidak di localhost:5000
```

### Menjalankan

Dari root monorepo:

```bash
npm run dev:frontend     # hanya frontend (Vite, http://localhost:5173)
npm run dev:all          # frontend + backend sekaligus di satu terminal
```

Kalau menjalankan langsung dari folder `frontend`, cukup `npm run dev`.

Buka browser dan akses: `http://localhost:5173`

### Build Production

```bash
npm run build -w frontend    # hasil build -> frontend/dist
npm run preview -w frontend  # cek hasil build secara lokal
npm run lint -w frontend     # ESLint untuk kode frontend
```

Untuk production dengan Docker (nginx menyajikan hasil build dan mem-proxy
`/api` ke backend), jalankan dari root monorepo:

```bash
docker compose up -d --build   # akses http://localhost:8080
```

### Menambah dependency

```bash
npm install nama-paket -w frontend      # dijalankan dari root monorepo
```

Jangan menjalankan `npm install` di dalam folder ini — itu membuat
`node_modules` dan lockfile terpisah. Lockfile tunggal ada di
`../package-lock.json`.

---

## 📂 Struktur Proyek

```
frontend/
├── Dockerfile                 # Build Vite + serve nginx
├── nginx.conf                 # Proxy /api/, /uploads/, /health
├── index.html                 # Entry HTML (font, Font Awesome, favicon)
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
├── eslint.config.js
├── .env.example               # Contoh VITE_API_BASE_URL
├── public/                    # Aset statis publik (favicon.svg, icons.svg)
├── screenshots/               # Tangkapan layar dokumentasi
└── src/
    ├── main.jsx               # Entry point (AuthProvider + ModalProvider)
    ├── App.jsx                # Shell SPA + lazy-load halaman
    ├── index.css
    ├── assets/                # Logo podo-rukun.webp, gambar hero, dll.
    ├── components/
    │   ├── Sidebar.jsx        # Navigasi sidebar + logout
    │   ├── Topbar.jsx         # Header halaman + info user
    │   ├── Pagination.jsx
    │   ├── IndonesianDatePickers.jsx
    │   ├── SaturdayPicker.jsx
    │   ├── ConfirmDeleteModal.jsx
    │   ├── PiketRotationCard.jsx  # Panel giliran piket otomatis
    │   ├── BackupCard.jsx         # Export/restore backup JSON (admin)
    │   └── AktivitasLogCard.jsx   # Log aktivitas sistem (admin)
    ├── context/
    │   ├── AuthContext.jsx    # State login, token & user di localStorage
    │   ├── ModalContext.jsx   # Dialog alert/confirm global
    │   ├── useAuth.js
    │   └── useModal.js
    ├── lib/
    │   └── api.js             # axios client + interceptor JWT + refresh token
    ├── data/
    │   └── mockData.js
    └── pages/
        ├── Login.jsx          # Login username + password (admin-login)
        ├── Dashboard.jsx
        ├── Pegawai.jsx        # CRUD pegawai (tabel users)
        ├── Absensi.jsx        # Monitoring + tambah/koreksi manual
        ├── Piket.jsx          # Jadwal piket, tukar, giliran
        ├── Cuti.jsx           # Peninjauan & keputusan izin/cuti
        ├── Laporan.jsx        # Rekap + export PDF/XLSX
        └── Pengaturan.jsx     # Lokasi, jam kerja, QR, hari libur, akun, backup
```

---

## 🔐 Login & Sesi

Login memakai **username + password** ke `POST /api/auth/admin-login`
(bukan NIP — NIP dipakai khusus login pegawai di app mobile). Akun
tersimpan di tabel `admin_accounts` pada backend, dibedakan lewat kolom
`role` (`admin` / `pimpinan`); sidebar & hak akses menyesuaikan role akun
yang login.

- `accessToken`, `refreshToken`, dan `user` disimpan di `localStorage`.
- Setiap request membawa header `Authorization: Bearer <accessToken>`.
- Jika request mendapat 401, `lib/api.js` mencoba refresh token **sekali**
  (single-flight: banyak request bersamaan hanya memicu satu refresh) lalu
  mengulang request asli.
- Jika refresh gagal, sesi dihapus dan aplikasi kembali ke halaman Login.

### Akun default (dari seeder backend)

| Role | Username | Password |
|---|---|---|
| Admin | `admin` | `Admin@12345` |
| Pimpinan | `pimpinan` | `Pimpinan@12345` |

---

## 🧹 Fitur Piket, Tukar Jadwal & Giliran

### Penugasan piket & notifikasi otomatis

Alur di halaman **Piket**:

1. Admin memilih tanggal **Sabtu**, lalu klik **Assign Piket**.
2. Tambahkan satu atau beberapa pegawai; baris masih berstatus **pending**
   sampai dikonfirmasi.
3. Tutup modal, lalu klik tombol **Konfirmasi Piket (N)** di atas pagination.
4. Backend menyimpan jadwal (`POST /api/piket`) dan **otomatis** membuat
   notifikasi in-app + mengirim push FCM ke pegawai yang baru ditugaskan.
5. Tidak ada lagi tombol manual **"Kirim Notifikasi"** per baris; endpoint
   lama `POST /api/piket/:id/notify` hanya dipertahankan untuk kompatibilitas.

### Tukar jadwal piket

Tukar jadwal dimediasi Admin (tidak ada pengajuan dari app mobile):
Admin mencatat permintaan tukar untuk pegawai pengganti, mencatat kesediaan
pengganti, lalu memberi keputusan setuju/tolak atau membatalkan permintaan.
Jika disetujui, jadwal berpindah ke pegawai pengganti dan notifikasi dikirim
ke kedua pegawai.

### Giliran piket otomatis

Tombol **Atur Jadwal Bergilir** membuka panel `PiketRotationCard`:

- Admin dapat mengaktifkan giliran, mengatur Sabtu pertama siklus, jumlah
  pegawai per Sabtu, jumlah pekan ke depan, mengurutkan daftar pegawai, dan
  men-generate jadwal.
- Pimpinan hanya dapat melihat panel (tanpa mengubah).
- Backend juga mengisi giliran secara berkala otomatis (default tiap 6 jam)
  dan mengirim notifikasi ke pegawai yang mendapat jadwal.

---

## 📸 Screenshots

### 🔐 Login
![Login](screenshots/login.png)

### 📊 Dashboard
![Dashboard](screenshots/dashboard.png)

### 👥 Pegawai
![Pegawai](screenshots/pegawai.png)

### 📋 Absensi
![Absensi](screenshots/absensi.png)

### 🧹 Piket
![Piket](screenshots/piket.png)

### 📅 Izin/Cuti
![Izin/Cuti](screenshots/cuti.png)

### 📈 Laporan
![Laporan](screenshots/laporan.png)

### ⚙️ Pengaturan
![Pengaturan](screenshots/pengaturan.png)

---

## 🖼️ Logo

Logo web ada di `src/assets/podo-rukun.webp` dan dipakai oleh `Sidebar.jsx`,
halaman `Login.jsx`, serta favicon di `index.html` (`image/webp`). Tidak perlu
menyalin logo ke `public/logo.png`.

---

## Build production

Dengan Docker Compose (lihat `docker-compose.yml` di root):

```bash
# di root monorepo
npm run build                    # build statis ke frontend/dist (VITE_API_BASE_URL=/api)
# atau lewat Docker (build + serve nginx). Build arg default sudah /api:
docker compose build frontend
docker compose up -d frontend
```

- `VITE_API_BASE_URL` production = `/api` (same-origin). Nginx memproksi `/api/`,
  `/uploads/`, dan `/health` ke container `backend:5000`, dan fallback SPA ke
  `index.html`.
- `index.html` tidak di-cache; aset ber-hash di-cache 7 hari.
- Untuk build statis tanpa Docker, salin `frontend/.env.example` menjadi
  `frontend/.env` dan pastikan `VITE_API_BASE_URL=/api`, lalu arahkan nginx ke
  `frontend/dist` dengan konfigurasi yang sama seperti `frontend/nginx.conf`.

---

## Catatan CORS

Backend membaca daftar origin dari env `CORS_ORIGINS` (dipisah koma). Jika
kosong, semua origin diizinkan sehingga development lokal tidak perlu
konfigurasi tambahan. Untuk production, isi `CORS_ORIGINS` di `backend/.env`
dengan domain frontend yang di-deploy. Jika memakai Docker Compose (nginx),
browser memanggil `/api` same-origin sehingga tidak terkena CORS.

---

## 👤 Data Diri

|                   |                           |
| ----------------- | ------------------------- |
| **Nama**          | Fernandhito Dian Pratama  |
| **NRP**           | 3124510004                |
| **Program Studi** | D3 PJJ Teknik Informatika |

---

## 📝 Lisensi

Proyek ini dibuat untuk keperluan akademik (Proyek Akhir).
