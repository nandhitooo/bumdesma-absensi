# Backend – Sistem Manajemen Absensi Pegawai Berbasis QR Code
### BUMDESMA Podo Rukun LKD

REST API untuk sistem absensi pegawai berbasis QR Code statis dengan validasi
geofencing. Melayani dua klien: **Website Admin/Pimpinan** (React) dan
**Aplikasi Mobile Pegawai E-Absensi** (Flutter, repositori terpisah), keduanya
lewat HTTP/JSON.

> **Bagian dari monorepo.** Folder ini adalah salah satu workspace npm di
> monorepo yang sama dengan `frontend`. Dependency di-install **sekali di root**
> (satu `node_modules`, satu `package-lock.json`), dan server dijalankan lewat
> script root `npm run dev:backend` / `npm run dev:all`. Panduan lengkap: lihat
> `README.md` di root monorepo.

## Stack Teknologi

| Layer | Teknologi |
|---|---|
| Runtime | Node.js + Express.js |
| Database | PostgreSQL (Sequelize ORM) |
| Autentikasi | JSON Web Token (JWT) + bcrypt |
| Keamanan | helmet, CORS (`CORS_ORIGINS`), express-rate-limit berlapis |
| Validasi lokasi | Haversine formula (geofencing) |
| QR Code | Library `qrcode` (generate PNG statis) |
| Export laporan | `pdfkit` (PDF) & `exceljs` (Spreadsheet) |
| Upload file | `multer` (lampiran surat izin/cuti) |
| Email OTP | `nodemailer` (SMTP) untuk reset password pegawai |
| Push notification | `firebase-admin` (FCM) untuk aplikasi mobile |

## Dua Jenis Akun, Dua Tabel Terpisah

Sistem ini **tidak** memakai satu tabel `users` dengan kolom `role` untuk
ketiga aktor. Sebagai gantinya:

- **`users`** — Pegawai saja. Login pakai **NIP + password** dari app
  mobile. Password awal adalah password sementara yang diinput Admin;
  pegawai **wajib ganti password** saat pertama kali login (`is_first_login`)
  dan wajib memiliki email pemulihan. Lupa password memakai kode OTP 6 digit
  yang dikirim ke email tersebut.
- **`admin_accounts`** — Admin & Pimpinan. Login pakai **username + password**
  dari Website. Dibedakan lewat kolom `role` (`admin` / `pimpinan`).

Konsekuensinya, kolom-kolom yang mencatat *siapa melakukan suatu aksi admin*
(`piket_schedules.assigned_by`, `leaves.reviewed_by`/`decided_by`,
`notifications.sent_by`, `attendances.corrected_by`) menunjuk ke
`admin_accounts.id`, bukan `users.id`.

## Arsitektur

Mengikuti *API-Driven Architecture* dengan pola *Client-Server* terpisah:
Aplikasi Mobile Pegawai (Flutter) dan Website Admin/Pimpinan (React) sama-sama
mengonsumsi REST API ini melalui HTTP/JSON.

## Struktur Folder

```
backend/
├── server.js                  # Entry point (DB, listen, top-up giliran piket)
├── Dockerfile                 # Image Node 22 alpine (context root monorepo)
├── .sequelizerc               # Path config/model/migration/seed Sequelize CLI
├── .env.example               # Contoh konfigurasi environment
├── docs/                      # Dokumentasi per modul (lihat docs/piket.md)
├── scripts/
│   ├── check-push.js          # Cek kesiapan konfigurasi FCM
│   └── migrate-leave-attachments.js # Rapikan lampiran lama per kategori
├── tests/
│   ├── backup-restore.test.js # Test backup/restore (stub DB)
│   └── piket-rotation.test.js # Test logika giliran piket
├── uploads/
│   ├── qrcode/                # Gambar QR Code hasil generate
│   └── surat-izin/            # Lampiran izin/cuti, dipisah per kategori
│       ├── sakit/
│       ├── izin/
│       ├── cuti/
│       ├── _tmp/              # staging multer, dipindah ke kategori setelah validasi
│       └── _lama/             # lampiran yatim hasil migrate-leave-attachments
└── src/
    ├── app.js                 # Konfigurasi Express (middleware, route)
    ├── config/                # Koneksi DB, config Sequelize CLI, validasi env
    ├── models/                # Model Sequelize + asosiasi (ERD)
    ├── migrations/            # Skema database (urut sesuai FK)
    ├── seeders/               # Data awal (akun, jadwal kerja, setting)
    ├── controllers/           # Logika bisnis per modul
    ├── routes/                # Definisi endpoint per modul
    ├── middlewares/           # Auth, error handler, upload, validasi
    ├── services/              # Layanan push notification FCM
    └── utils/                 # JWT, geofencing, notifier, mailer, report, piketRotation, dsb.
```

Merapikan lampiran lama ke folder kategori (idempotent; dry-run dulu, lalu terapkan):

```bash
# dari root monorepo (script root mem-proxy ke workspace backend)
npm run attachments:migrate            # dry-run: tampilkan rencana pemindahan
npm run attachments:migrate -- --apply # benar-benar pindahkan + update database

# atau langsung di workspace backend
npm run attachments:migrate -w backend
cd backend && npm run attachments:migrate -- --apply
```

Semua script npm backend dan cara memanggilnya dari root monorepo:

| Script | Dari root monorepo | Fungsi |
| --- | --- | --- |
| `dev` | `npm run dev:backend` | Nodemon + `server.js` (auto-reload) |
| `start` | `npm start` | Produksi (`node server.js`, tanpa reload) |
| `db:create` | `npm run db:create -w backend` | Buat database |
| `db:migrate` | `npm run db:migrate` | Jalankan migrasi |
| `db:migrate:undo` | `npm run db:migrate:undo -w backend` | Rollback migrasi terakhir |
| `db:seed` | `npm run db:seed` | Isi data awal |
| `db:seed:undo` | `npm run db:seed:undo -w backend` | Rollback seeder |
| `db:reset` | `npm run db:reset -w backend` | Undo all + migrate + seed |
| `push:check` | `npm run push:check -w backend` | Cek konfigurasi push notification (FCM) |
| `attachments:migrate` | `npm run attachments:migrate` | Rapikan lampiran ke folder kategori (tambah `-- --apply` untuk menerapkan) |
| `test` | `npm test` | Test backend (`node --test`) |
| `test:backup` | `npm run test:backup -w backend` | Test khusus backup/restore |

## Konfigurasi Environment (`backend/.env`)

Salin dari `.env.example`, lalu sesuaikan:

| Variabel | Keterangan |
|---|---|
| `PORT` | Port HTTP server (default `5000`) |
| `NODE_ENV` | `development` / `production` / `test` |
| `APP_URL` | URL publik backend (dipakai untuk konteks aplikasi) |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_DIALECT`, `DB_SSL` | Koneksi PostgreSQL; bisa juga memakai `DATABASE_URL` |
| `JWT_SECRET`, `JWT_REFRESH_SECRET` | **Wajib diisi**, harus berbeda; disarankan minimal 32 karakter acak |
| `JWT_EXPIRES_IN` | Masa berlaku access token (fallback kode: `30m`; contoh env: `1d`) |
| `JWT_REFRESH_EXPIRES_IN` | Masa berlaku refresh token (fallback kode: `7d`) |
| `CORS_ORIGINS` | Daftar origin production dipisah koma; kosong = semua origin diizinkan |
| `API_RATE_LIMIT_PER_MINUTE` | Batas request global per menit (default `300`) |
| `TRUST_PROXY` | Jumlah hop reverse proxy tepercaya (mis. `1` di balik nginx Docker) |
| `OFFICE_LATITUDE`, `OFFICE_LONGITUDE`, `GEOFENCE_RADIUS_METERS` | Nilai awal setting kantor yang dipakai seeder |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` | Pengiriman email OTP reset password pegawai |
| `GOOGLE_APPLICATION_CREDENTIALS` | Path file service account Firebase untuk push FCM; opsional (tanpa ini push dilewati, notifikasi in-app tetap jalan) |
| `PIKET_ROTATION_TOPUP_MS` | Interval top-up jadwal giliran piket otomatis (default 6 jam) |

Catatan: jadwal kerja, koordinat kantor, radius, dan hari libur disimpan di
tabel `system_settings` / `work_schedules` dan bisa diubah dari menu
**Pengaturan** website. Variabel default di `.env.example` dipakai saat seeder.

## Skema Database

- **users** — data Pegawai (NIP, nama, email, password, jabatan, phone, status,
  `is_first_login`, OTP reset password + kedaluwarsa)
- **admin_accounts** — data Admin & Pimpinan (username, nama, password, role,
  status, `is_first_login`)
- **work_schedules** — jadwal kerja reguler (Senin–Jumat) & piket (Sabtu)
- **qr_codes** — token QR Code statis (hanya satu token aktif pada satu waktu)
- **attendances** — riwayat presensi harian (1 baris per pegawai per tanggal),
  termasuk lokasi & jarak masuk/pulang, status, lembur, keterlambatan, koreksi manual
- **leaves** — pengajuan izin/cuti (alur: pending → diteruskan Admin →
  approved/rejected Pimpinan) beserta lampiran
- **piket_schedules** — penugasan piket Sabtu per pegawai; `notification_sent`
  menjadi `true` otomatis setelah notifikasi terkirim
- **piket_swaps** — permintaan tukar jadwal piket (admin-mediated:
  `menunggu_pengganti` → `menunggu_admin` → `approved`/`rejected`/`cancelled`)
- **piket_rotation_members** — daftar pegawai berurut untuk giliran piket otomatis
- **notifications** — notifikasi in-app untuk pegawai (jadwal piket, keputusan
  izin/cuti), ditampilkan di lonceng Dashboard aplikasi mobile
- **push_tokens** — token FCM perangkat pegawai (Android/iOS) untuk push notification
- **system_settings** — parameter sistem (koordinat kantor, radius geofencing,
  hari libur nasional, konfigurasi giliran piket)
- **activity_logs** — audit trail seluruh aktivitas penting, mencatat aktor
  pegawai (`user_id`) maupun admin/pimpinan (`admin_id` + `actor_type`)

## Instalasi & Menjalankan

### 1. Prasyarat
- Node.js ≥ 18
- PostgreSQL ≥ 13

### 2. Setup (dari root monorepo)

Backend adalah salah satu workspace, jadi dependency **di-install sekali di
root monorepo**, bukan di dalam folder ini:

```bash
cd ..                                          # root monorepo
npm install                                    # dependency backend + frontend -> satu node_modules di root
cp backend/.env.example backend/.env
# sesuaikan DB_HOST, DB_USER, DB_PASSWORD, JWT_SECRET, JWT_REFRESH_SECRET, dst.
```

### 3. Buat database & jalankan migrasi + seeder

Semua perintah dijalankan dari **root monorepo** dan diarahkan ke workspace
backend dengan flag `-w`:

```bash
npm run db:create  -w backend
npm run db:migrate -w backend
npm run db:seed    -w backend
```

Tersedia juga `db:migrate:undo`, `db:seed:undo`, dan `db:reset`
(undo all + migrate + seed) dengan pola yang sama.

> Migration bersifat idempotent untuk tabel yang mungkin sudah ada secara
> manual di database kamu (`admin_accounts`, kolom `email`) — aman
> dijalankan ulang tanpa menimpa data yang sudah ada.

### 4. Jalankan server (dari root monorepo)
```bash
npm run dev:backend   # hanya backend, nodemon (development)
npm run dev:all       # backend + frontend sekaligus di satu terminal
npm start             # production (node server.js, tanpa auto-reload)
```

Alternatif lain yang setara: `npm run dev -w backend`.

Server berjalan di `http://localhost:5000`, base URL API:
`http://localhost:5000/api`, health check: `GET /health`.

Kalau backend diakses dari HP fisik (app mobile lewat USB) atau dari
perangkat lain di jaringan yang sama, pastikan server mendengarkan di
`0.0.0.0` / IP LAN yang bisa diakses perangkat tersebut.

### 5. Menjalankan test

```bash
npm test                         # semua test backend (node --test)
npm run test:backup -w backend   # test backup/restore
```

Test yang tersedia tidak membutuhkan database berjalan (backup-restore memakai
stub, piket-rotation menguji logika tanggal murni).

### Akun default (dari seeder)

| Peran | Login pakai | Username/NIP | Password |
|---|---|---|---|
| Admin | Website (username) | `admin` | `Admin@12345` |
| Pimpinan | Website (username) | `pimpinan` | `Pimpinan@12345` |
| Pegawai contoh | App mobile (NIP) | `001` | `Pegawai@123` (wajib ganti password saat login pertama) |
| Pegawai demo | App mobile (NIP) | `3124510004` | `12345678` (email sudah terisi) |

### Production: migrasi database & akun admin pertama

Di production jangan jalankan `db:seed`: seeder berisi password default dan
seeder akun admin diblokir saat `NODE_ENV=production`. Langkah singkat dengan
Docker Compose:

```bash
# 1. Salin backend/.env.example -> backend/.env, isi DB_PASSWORD, JWT_SECRET,
#    JWT_REFRESH_SECRET, CORS_ORIGINS, SMTP_*, dan GOOGLE_APPLICATION_CREDENTIALS.

# 2. Migrasi database (service `migrate` juga berjalan otomatis saat `up`)
docker compose run --rm migrate

# 3. Buat akun Admin pertama tanpa password default
docker compose run --rm --no-deps backend \
  node scripts/create-admin.js --username admin --name "Administrator BUMDESMA" --role admin
# Password acak kuat dicetak sekali di layar; akun wajib ganti password saat
# login pertama. Bisa juga pakai --password '...' (minimal 10 karakter) atau
# env ADMIN_PASSWORD.

# 4. Cek kesehatan backend
curl -f http://127.0.0.1:5000/health
```

Catatan production:
- File upload (lampiran surat izin + gambar QR) ada di `backend/uploads` (di-mount dari host).
- Database PostgreSQL memakai volume `db_data` (persisten).
- File service account Firebase disimpan di `backend/secrets/` (di-mount read-only, di luar image) dan diarahkan lewat `GOOGLE_APPLICATION_CREDENTIALS=/app/backend/secrets/<nama-file>.json`.
- `NODE_ENV=production`, `TRUST_PROXY=1`, dan `CORS_ORIGINS` wajib diisi (lihat `.env.example`).
- Health check tersedia di `GET /health` (backend dan proxy nginx).

## Ringkasan Endpoint API

Seluruh endpoint (kecuali login/refresh/lupa password) memerlukan header
`Authorization: Bearer <accessToken>`. Endpoint `/api/auth/*` dibatasi rate
limiter (login/admin-login/forgot-password lebih ketat: 10 percobaan per 15
menit; endpoint auth lain 100 per 15 menit), dan `/api/*` memakai limiter
global (default 300 per menit).

### Auth (`/api/auth`)
| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| POST | `/login` | Publik | Pegawai, body `{ nip, password }`; response berisi `mustChangePassword` & `mustAddEmail` |
| POST | `/admin-login` | Publik | Admin/Pimpinan, body `{ username, password }` |
| POST | `/refresh-token` | Publik | Body `{ refreshToken }`; mengembalikan `accessToken` baru |
| POST | `/forgot-password` | Publik | Body `{ nip }`; kirim OTP 6 digit ke email pemulihan |
| POST | `/reset-password` | Publik | Body `{ nip, otp, newPassword }` |
| POST | `/change-password` | Semua akun | Body `{ oldPassword, newPassword, email? }` — email wajib untuk pegawai |
| POST | `/change-username` | Admin/Pimpinan | Body `{ newUsername, password }` |
| POST | `/email` | Pegawai | Body `{ email }` — lengkapi/perbarui email pemulihan |
| GET | `/me` | Semua akun | Profil akun aktif |
| POST | `/logout` | Semua akun | Catat logout di activity log |

### Pegawai (`/api/users`)
| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| GET | `/` | Admin, Pimpinan | Query: `status`, `search`, `page`, `limit` |
| GET | `/:id` | Admin, Pimpinan | Detail pegawai |
| POST | `/` | Admin | Tambah pegawai (NIP, nama, jabatan, password sementara) |
| PUT | `/:id` | Admin | Ubah data pegawai |
| PATCH | `/:id/status` | Admin | Aktifkan/nonaktifkan (`active`/`inactive`) |
| POST | `/:id/reset-password` | Admin | Reset password pegawai |
| DELETE | `/:id` | Admin | Soft delete |

### Absensi (`/api/attendance`)
| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| POST | `/scan` | Pegawai | Scan QR Code (mobile), body token QR + koordinat |
| GET | `/me` | Pegawai | Riwayat absensi sendiri (`start`, `end`) |
| GET | `/` | Admin, Pimpinan | Monitoring; filter `tanggal`, `start`, `end`, `user_id`, `status`, `page`, `limit` |
| GET | `/dashboard-summary` | Admin, Pimpinan | Ringkasan dashboard (`tanggal`) |
| POST | `/` | Admin | Buat data absensi manual (mis. alpa/izin/cuti) |
| PUT | `/:id` | Admin | Koreksi manual data absensi |

### Izin/Cuti (`/api/leaves`)
| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| POST | `/` | Pegawai | Multipart, field `file` (PDF/DOCX/JPG/PNG, maks 5 MB) |
| GET | `/me` | Pegawai | Pengajuan milik sendiri |
| GET | `/` | Admin, Pimpinan | Admin melihat semua; Pimpinan melihat yang sudah diteruskan |
| PUT | `/:id/review` | Admin | Teruskan pengajuan ke Pimpinan |
| PUT | `/:id/decision` | Pimpinan | Body `{ decision: 'approved'\|'rejected', catatan_keputusan }` |

### Piket (`/api/piket`)
| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| GET | `/` | Admin, Pimpinan | Daftar jadwal piket; query `start`, `end`, `search`, `page`, `limit` |
| GET | `/me` | Pegawai | Jadwal piket milik sendiri |
| GET | `/rotation` | Admin, Pimpinan | Konfigurasi & daftar giliran piket |
| PUT | `/rotation` | Admin | Ubah konfigurasi giliran |
| PUT | `/rotation/members` | Admin | Ganti daftar pegawai giliran (urut) |
| POST | `/rotation/generate` | Admin | Generate jadwal giliran untuk beberapa pekan ke depan |
| GET | `/swaps` | Admin, Pimpinan | Daftar permintaan tukar jadwal |
| POST | `/:id/swap` | Admin | Catat permintaan tukar, body `{ replacementUserId }` |
| PUT | `/swaps/:swapId/agree` | Admin | Catat kesediaan pegawai pengganti |
| PUT | `/swaps/:swapId/decision` | Admin | Body `{ decision, catatan }` — keputusan akhir |
| DELETE | `/swaps/:swapId` | Admin | Batalkan permintaan tukar berjalan |
| POST | `/` | Admin | Assign piket, body `{ tanggal, userIds[] }`; notifikasi dikirim otomatis |
| POST | `/:id/notify` | Admin | Legacy/kompatibilitas — halaman Piket tidak lagi memakai tombol manual |
| DELETE | `/:id` | Admin | Hapus satu jadwal piket |

> Detail alur, state machine, dan aturan validasi: **[docs/piket.md](docs/piket.md)**.

### Notifikasi & Push (`/api/notifications`, `/api/push`)
| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| GET | `/api/notifications` | Pegawai | Daftar notifikasi in-app milik sendiri |
| GET | `/api/notifications/unread-count` | Pegawai | Jumlah notifikasi belum dibaca |
| POST | `/api/notifications/read-all` | Pegawai | Tandai semua sudah dibaca |
| POST | `/api/push/register` | Pegawai | Body `{ nip, token, platform }` — daftarkan token FCM |
| POST | `/api/push/unregister` | Pegawai | Body `{ nip, token }` — lepas token saat logout |

### Laporan (`/api/reports`) — Admin, Pimpinan
| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/summary?start=&end=&user_id=` | Rekap ringkas periode |
| GET | `/attendance/export?start=&end=&format=pdf\|xlsx&type=harian\|mingguan\|bulanan\|tahunan&user_id=` | Export laporan absensi |

### Pengaturan (`/api/settings`)
| Method | Endpoint | Akses | Keterangan |
|---|---|---|---|
| GET | `/` | Admin, Pimpinan, Pegawai | Seluruh parameter sistem + jadwal kerja |
| PUT | `/` | Admin | Ubah setting (koordinat, radius, hari libur, dll.) |
| PUT | `/work-schedule/:dayType` | Admin | Ubah jadwal `reguler`/`sabtu` |
| GET | `/qr-code` | Admin, Pimpinan | QR Code aktif |
| POST | `/qr-code/generate` | Admin | Generate/regenerasi QR Code statis |

### Log Aktivitas (`/api/activity-logs`) — Admin
| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/` | Query filter `action`, `start`, `end`, `page`, `limit` |

### Backup & Restore (`/api/backup`) — Admin
| Method | Endpoint | Keterangan |
|---|---|---|
| GET | `/export` | Unduh backup seluruh data dalam JSON |
| GET | `/stats` | Ringkasan jumlah baris per tabel |
| POST | `/restore` | Multipart `file` + field `confirm` bernilai `RESTORE` |

## Logika Bisnis Utama

**Scan QR (`POST /api/attendance/scan`)** — menjalankan beberapa lapis validasi:
1. **Autentikasi**: token JWT pegawai (middleware `authenticate`).
2. **Token QR**: memverifikasi token cocok dengan QR Code statis aktif.
3. **Geofencing**: Haversine formula, ditolak jika jarak > radius (default 50m).
4. **Jadwal & hari libur**: absensi ditolak pada hari libur nasional; Senin–Jumat
   memakai jadwal reguler, Sabtu hanya jika terdaftar di `piket_schedules`.
5. **Izin/cuti**: jika pegawai punya izin/cuti approved pada tanggal itu, scan ditutup.
6. Jika belum ada check-in → **absen masuk** (tepat waktu/terlambat sesuai
   toleransi); jika sudah check-in tanpa check-out → **absen pulang**
   (normal/lembur); jika sudah lengkap → ditolak. Admin dapat membuat atau
   mengoreksi absensi secara manual.

**Alur Izin/Cuti**: `pending` (diajukan pegawai) → `diteruskan` (ditinjau
Admin) → `approved`/`rejected` (keputusan Pimpinan). Jenis: `izin`, `sakit`,
`cuti`. Saat disetujui, sistem mengisi rekap harian berstatus **Izin/Cuti**
pada rentang tanggal terkait dan mengirim notifikasi (in-app + push FCM) ke
pegawai.

**Notifikasi in-app + Push FCM**: setiap notifikasi piket dan keputusan
izin/cuti disimpan di tabel `notifications` (dibaca aplikasi mobile lewat
`GET /api/notifications*`), lalu dikirim sebagai push FCM ke perangkat yang
token-nya terdaftar di `push_tokens`. Kegagalan push tidak menggagalkan proses
bisnis; aplikasi mobile tetap menerima notifikasi in-app saat polling. Token
invalid/kedaluwarsa otomatis dihapus dari `push_tokens`.

**Penugasan Piket**: Admin memilih pegawai lewat tombol **Assign Piket**
(baris pending muncul di list) lalu menekan **Konfirmasi Piket** →
`POST /api/piket` mengirim seluruh `userIds` sekaligus → backend membuat baris
`piket_schedules`, otomatis membuat notifikasi in-app, mengirim push FCM, dan
menandai `notification_sent = true`. Endpoint `POST /api/piket/:id/notify`
dipertahankan hanya untuk kompatibilitas.

**Tukar Jadwal Piket**: pegawai minta digantikan secara lisan ke Admin → Admin
mencatat permintaan (`POST /api/piket/:id/swap`, status `menunggu_pengganti`)
→ Admin mencatat kesediaan pengganti (`PUT /api/piket/swaps/:swapId/agree`,
status `menunggu_admin`) → Admin memberi keputusan
(`PUT /api/piket/swaps/:swapId/decision`). Jika disetujui, jadwal berpindah ke
pegawai pengganti dan notifikasi otomatis dikirim ke kedua pegawai. Tidak ada
pengajuan dari app mobile. Detail: **[docs/piket.md](docs/piket.md)**.

**Giliran Piket Otomatis**: daftar pegawai berurut di `piket_rotation_members`
bergiliran tiap Sabtu sesuai konfigurasi (`piket_rotation_enabled`,
`piket_rotation_start`, `piket_rotation_per_sabtu`, `piket_rotation_weeks_ahead`).
Saat server start dan secara berkala (default tiap 6 jam, bisa diatur lewat
`PIKET_ROTATION_TOPUP_MS`), backend mengisi jadwal beberapa pekan ke depan
secara idempotent dan mengirim notifikasi. Admin dapat mengatur lalu
meng-generate jadwal dari halaman Piket; Pimpinan hanya melihat.

**Lupa Password Pegawai**: `POST /api/auth/forgot-password` membuat OTP 6 digit
(hash bcrypt, berlaku 15 menit) dan mengirimkannya via SMTP ke email pemulihan.
Respons selalu generik agar NIP tidak bisa ditebak. `POST /api/auth/reset-password`
memverifikasi NIP + OTP + password baru minimal 8 karakter.

**QR Code statis**: hanya satu token aktif pada satu waktu; generate/regenerasi
otomatis menonaktifkan token sebelumnya dan menghasilkan gambar PNG baru.

**Backup & Restore**: Admin dapat mengunduh backup JSON (format v2) berisi data
tabel utama dan mengembalikannya lewat `POST /api/backup/restore` (multipart
`file`, field `confirm` harus `RESTORE`, maks 20 MB). File backup memuat data
sensitif termasuk password ter-hash — simpan di tempat aman.

## Catatan

- Password disimpan ter-hash dengan bcrypt (10 rounds), baik di `users`
  maupun `admin_accounts`.
- Soft delete pada tabel `users` dan `admin_accounts` (kolom `deleted_at`)
  agar riwayat presensi/aktivitas tetap terjaga walau akunnya dihapus.
- `activity_logs` mencatat setiap aksi penting untuk kebutuhan audit trail,
  baik dari pegawai maupun admin/pimpinan (login, perubahan data, koreksi
  absensi, keputusan izin/cuti, restore backup, dsb.).
- Validasi environment saat boot: server gagal start jika `JWT_SECRET` kosong,
  `JWT_REFRESH_SECRET` kosong, atau keduanya sama.
- Belum ada endpoint aktif di router utama untuk mengelola (`create`/`update`)
  akun `admin_accounts` lewat API — akun Admin/Pimpinan awal dibuat lewat
  seeder dan dapat ditambahkan manual ke database.
- Push FCM membutuhkan `GOOGLE_APPLICATION_CREDENTIALS`; cek dengan
  `npm run push:check -w backend`. Tanpa konfigurasi itu, backend tetap jalan
  dan notifikasi in-app tetap berfungsi.
