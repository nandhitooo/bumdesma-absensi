# Panduan Deployment Production — BUMDESMA

Panduan dari nol untuk menjalankan sistem absensi BUMDESMA di satu server
Ubuntu (VPS atau server kantor): PostgreSQL, backend, website Admin/Pimpinan
(nginx) lewat Docker Compose, HTTPS Let's Encrypt, backup/restore, dan update.

> Ganti `absensi.example.com` dengan domain Anda. Domain belum ada? Belum bisa
> pakai Let's Encrypt (sertifikat butuh domain); sementara itu pasang DNS A
> record domain ke IP publik server, atau pakai IP untuk uji coba tanpa HTTPS
> (tidak disarankan untuk production).

Struktur server yang dipakai:

```
Browser / APK mobile
        │ HTTPS (443)
        ▼
nginx host + sertifikat Let's Encrypt  ──► 127.0.0.1:8080
                                                │
                                    container frontend (nginx)
                                      ├─ /api/     ──► backend:5000
                                      ├─ /uploads/ ──► backend:5000
                                      ├─ /health   ──► backend:5000
                                      └─ lainnya   ──► index.html (SPA)
                                                │
                                        container backend ──► container db (PostgreSQL)
```

Semua data penting di host:

- `backend/uploads/` — lampiran surat izin + gambar QR + foto profil.
- `backend/secrets/` — file service account Firebase (di-mount read-only).
- volume Docker `bumdesma_db_data` — database PostgreSQL.
- `.env` (root repo) dan `backend/.env` — konfigurasi + secret.

---

## 1. Prasyarat

- Server Ubuntu 22.04 / 24.04 dengan akses SSH dan sudo.
- Domain dengan A record `absensi.example.com` → IP publik server.
- Port 80 dan 443 terbuka dari internet (di VPS: security group/firewall
  provider; di server kantor: port forwarding router ke IP LAN server).
- Port 22 (SSH) untuk admin. Port 5000, 5433, 8080 tidak perlu dibuka ke publik.

## 2. Siapkan server

```bash
sudo apt update && sudo apt upgrade -y
sudo apt install -y git curl ufw nginx certbot python3-certbot-nginx

# Docker Engine + plugin compose (repo resmi Docker)
curl -fsSL https://get.docker.com | sudo sh
sudo usermod -aG docker "$USER"
# logout lalu login lagi supaya grup docker aktif
docker --version
docker compose version

# Firewall: hanya SSH, HTTP, HTTPS yang terbuka ke publik
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

## 3. Ambil kode

```bash
sudo mkdir -p /opt/bumdesma-absensi
sudo chown "$USER":"$USER" /opt/bumdesma-absensi
git clone <URL-REPO-WEB-ANDA> /opt/bumdesma-absensi
cd /opt/bumdesma-absensi
```

(Cara lain: unggah folder proyek lewat `scp`/`rsync` ke `/opt/bumdesma-absensi`.)

## 4. Konfigurasi environment

### 4a. `.env` root repo (dipakai Docker Compose)

Buat `/opt/bumdesma-absensi/.env` (tidak ikut ter-commit):

```dotenv
# Nama & kredensial database (dipakai service db, migrate, backend)
DB_NAME=bumdesma_absensi
DB_USER=postgres
DB_PASSWORD=GANTI_DENGAN_PASSWORD_KUAT

# Jumlah hop proxy: 2 karena ada nginx host + nginx container di depan backend
TRUST_PROXY=2

# Port di host. 8080 hanya diakses nginx host lewat 127.0.0.1.
BACKEND_PORT=5000
FRONTEND_PORT=8080
DB_PUBLISHED_PORT=5433
```

> Catatan: `DB_NAME`, `DB_USER`, `DB_PASSWORD` di compose diambil dari `.env`
> root ini (bukan dari `backend/.env`). Jangan biarkan default `postgres`.

### 4b. `backend/.env`

```bash
cp backend/.env.example backend/.env
nano backend/.env
```

Isi minimal untuk production:

- `NODE_ENV=production` (compose juga memaksa ini).
- `APP_URL=https://absensi.example.com`
- `TRUST_PROXY=2` (compose memakai nilai dari `.env` root; samakan).
- `CORS_ORIGINS=https://absensi.example.com`
- `DB_PASSWORD=` samakan dengan `.env` root (untuk keperluan lokal/manual).
- `JWT_SECRET` dan `JWT_REFRESH_SECRET`: dua nilai acak berbeda, minimal 32
  karakter. Buat dengan `openssl rand -hex 32`.
- `SMTP_*`: akun email pengirim OTP reset password (lihat komentar di file).
- `GOOGLE_APPLICATION_CREDENTIALS=/app/backend/secrets/firebase-service-account.json`
  (opsional; tanpa ini push FCM dilewati, notifikasi in-app tetap jalan).

Pastikan file tidak bisa dibaca orang lain:

```bash
chmod 600 backend/.env .env
```

### 4c. Firebase service account (di luar image)

```bash
mkdir -p backend/secrets
# unggah file JSON service account Firebase ke backend/secrets/
# (Firebase Console -> Project settings -> Service accounts -> Generate new private key)
chmod 600 backend/secrets/firebase-service-account.json
```

File di `backend/secrets/` tidak di-commit dan tidak masuk image Docker; hanya
di-mount read-only ke container.

### 4d. Folder upload

```bash
mkdir -p backend/uploads
sudo chown -R 1000:1000 backend/uploads
```

(Container backend berjalan sebagai user `node`, UID 1000.)

## 5. Jalankan stack

```bash
cd /opt/bumdesma-absensi
docker compose up -d --build
docker compose ps
docker compose logs --tail=50 backend
```

Yang terjadi:

1. `db` (PostgreSQL 16) start dengan volume persisten `db_data`.
2. `migrate` menjalankan `sequelize-cli db:migrate` sekali (gagal = backend tidak start).
3. `backend` start setelah migrasi selesai, health check `GET /health`.
4. `frontend` (nginx + hasil build Vite, `VITE_API_BASE_URL=/api`) listen di port 8080 host.

> Jangan jalankan `db:seed` di production: seeder berisi akun pegawai contoh
> dengan password default, dan seeder akun admin diblokir saat `NODE_ENV=production`.

Cek cepat dari server:

```bash
curl -fsS http://127.0.0.1:5000/health      # {"success":true,...}
curl -fsS http://127.0.0.1:8080/health      # lewat nginx container
curl -fsS http://127.0.0.1:8080/ | head -n 5  # index.html
```

Kalau perlu menjalankan migrasi manual (mis. setelah update):

```bash
docker compose run --rm migrate
```

## 6. Buat akun Admin pertama (tanpa password default)

```bash
docker compose run --rm --no-deps backend \
  node scripts/create-admin.js \
  --username admin --name "Administrator BUMDESMA" --role admin
```

Script membuat password acak kuat dan mencetaknya SEKALI. Catat password itu,
lalu ganti saat login pertama (akun dibuat dengan `is_first_login=true`).
Bisa juga menentukan password sendiri: tambahkan `--password '...'` (minimal
10 karakter) atau env `ADMIN_PASSWORD`.

Akun Pimpinan dibuat dengan perintah yang sama, `--role pimpinan`.

## 7. HTTPS dengan Let's Encrypt

1. Pastikan DNS `absensi.example.com` sudah mengarah ke IP server.
2. Ambil sertifikat (nginx host belum punya site memakai domain ini):

```bash
sudo certbot certonly --nginx -d absensi.example.com
```

3. Buat file `/etc/nginx/sites-available/absensi`:

```nginx
server {
    listen 80;
    server_name absensi.example.com;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name absensi.example.com;

    ssl_certificate     /etc/letsencrypt/live/absensi.example.com/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/absensi.example.com/privkey.pem;

    # Lampiran surat izin/cuti
    client_max_body_size 10m;

    location / {
        proxy_pass http://127.0.0.1:8080;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        # Export laporan PDF/Excel bisa lebih lama dari 60 detik.
        proxy_read_timeout 120s;
    }
}
```

4. Aktifkan lalu reload:

```bash
sudo ln -sf /etc/nginx/sites-available/absensi /etc/nginx/sites-enabled/absensi
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
```

5. Perpanjangan sertifikat otomatis oleh `certbot.timer` (cek dengan
   `sudo systemctl list-timers | grep certbot`).

6. Cek dari luar:

```bash
curl -fsS https://absensi.example.com/health
```

7. Pastikan `CORS_ORIGINS=https://absensi.example.com` di `backend/.env`, lalu
   `docker compose up -d` bila diubah.

## 8. Aplikasi mobile (Flutter)

Di repo mobile (`absensi_bumdesma`):

1. `.env` harus berisi:

   ```dotenv
   API_BASE_URL=https://absensi.example.com
   OFFICE_LATITUDE=...
   OFFICE_LONGITUDE=...
   OFFICE_RADIUS_METERS=50
   MAPS_API_ANDROID=...
   MAPS_API_IOS=...
   PUSH_NOTIFICATIONS_ENABLED=true
   ```

   Ingat: `.env` ikut terbundel di APK — jangan isi secret server. Batasi API
   key Google Maps di Google Cloud Console (package name
   `com.bumdesma.absensi_bumdesma` + SHA-1 sertifikat signing).

2. Siapkan signing release (`android/key.properties`, lihat
   `android/key.properties.example` dan `README.md` repo mobile).

3. Build:

   ```bash
   flutter build apk --release
   ```

   Hasil: `build/app/outputs/flutter-apk/app-release.apk`.
4. Bagikan APK ke pegawai (atau unggah ke Play Store). Untuk update, naikkan
   `version` di `pubspec.yaml` lalu build ulang.

## 9. Backup & restore

Backup **database + uploads** adalah backup utama. Backup dari menu website
(**Backup** untuk Admin) menghasilkan file JSON logis; berguna untuk memindah
data lewat UI, tetapi bukan pengganti `pg_dump` (tidak berisi skema/migrasi).

### Backup manual

Perintah di bawah memakai nilai default (`postgres` / `bumdesma_absensi`).
Sesuaikan `-U` dan `-d` bila Anda mengganti `DB_USER`/`DB_NAME` di `.env`.

```bash
cd /opt/bumdesma-absensi
mkdir -p /var/backups/bumdesma

# 1. Database (format custom, terkompresi)
docker compose exec -T db pg_dump -U postgres -d bumdesma_absensi --format=custom \
  | gzip > /var/backups/bumdesma/db-$(date +%F-%H%M).dump.gz

# 2. Uploads + file Firebase secret (secret simpan di tempat aman)
tar czf /var/backups/bumdesma/uploads-$(date +%F-%H%M).tar.gz -C backend uploads secrets

# 3. Salin .env root dan backend/.env ke tempat aman di luar server
```

Simpan salinan backup di mesin lain (mis. `scp`/`rsync` ke komputer kantor atau
object storage). Backup di disk server yang sama bukan backup bencana.

### Backup otomatis (cron harian)

Buat `/usr/local/bin/bumdesma-backup`:

```bash
#!/usr/bin/env bash
set -euo pipefail
cd /opt/bumdesma-absensi
DIR=/var/backups/bumdesma
mkdir -p "$DIR"
docker compose exec -T db pg_dump -U postgres -d bumdesma_absensi --format=custom \
  | gzip > "$DIR/db-$(date +%F).dump.gz"
tar czf "$DIR/uploads-$(date +%F).tar.gz" -C backend uploads secrets
# Simpan 14 hari terakhir
find "$DIR" -type f -mtime +14 -delete
```

```bash
sudo chmod +x /usr/local/bin/bumdesma-backup
sudo crontab -e
# tambahkan: 0 2 * * * /usr/local/bin/bumdesma-backup
```

### Restore

Restore database menimpa data yang ada. Hentikan backend dulu agar tidak ada
koneksi yang menulis:

```bash
cd /opt/bumdesma-absensi
docker compose stop backend

# (opsional) backup kondisi sekarang sebelum restore
docker compose exec -T db pg_dump -U postgres -d bumdesma_absensi --format=custom \
  | gzip > /var/backups/bumdesma/pre-restore-$(date +%F-%H%M).dump.gz

# Restore database
gunzip -c /var/backups/bumdesma/db-YYYY-MM-DD.dump.gz \
  | docker compose exec -T db pg_restore -U postgres -d bumdesma_absensi --clean --if-exists --no-owner

# Restore uploads + secrets
tar xzf /var/backups/bumdesma/uploads-YYYY-MM-DD.tar.gz -C backend
sudo chown -R 1000:1000 backend/uploads

docker compose start backend
docker compose ps
curl -fsS https://absensi.example.com/health
```

Kalau database masih kosong / belum pernah dimigrasi (mis. server baru):
jalankan `docker compose run --rm migrate` dulu, baru restore.

Restore lewat website: menu **Backup** (Admin) → unggah file JSON backup →
masukkan password admin. Hanya untuk file yang dibuat oleh menu Backup.

### Setelah restore, cek

- Login Admin di website.
- Buka Dashboard, Absensi, Laporan.
- Cek satu lampiran izin (`/uploads/...`) bisa dibuka.
- Cek data pegawai dan absensi terbaru.

## 10. Update aplikasi

```bash
cd /opt/bumdesma-absensi

# 1. Backup dulu (wajib sebelum update yang membawa migrasi)
/usr/local/bin/bumdesma-backup

# 2. Ambil kode terbaru
git pull --ff-only

# 3. Build ulang image & terapkan (migrasi jalan otomatis lewat service `migrate`)
docker compose build
docker compose up -d

# 4. Verifikasi
docker compose ps
docker compose logs --tail=50 backend
curl -fsS https://absensi.example.com/health
```

Kalau ada perubahan `.env` atau `backend/.env`, `docker compose up -d` akan
membuat ulang container backend.

Rollback cepat bila update bermasalah:

```bash
git log --oneline -5          # cari commit sebelumnya
git checkout <commit-lama>
docker compose build
docker compose up -d
# Database: pulihkan dari backup pre-update bila migrasi baru sudah mengubah skema
```

Jangan jalankan `db:migrate:undo` di production tanpa backup yang sudah diuji.

## 11. Cek rutin & troubleshooting

| Gejala | Cek |
| --- | --- |
| Website tidak bisa dibuka | `docker compose ps`, `sudo nginx -t`, `sudo systemctl status nginx`, `sudo ufw status` |
| `/health` gagal | `docker compose logs backend`, `docker compose logs db` |
| Login gagal semua / 500 | `docker compose logs backend`; pastikan `JWT_SECRET` & `JWT_REFRESH_SECRET` terisi dan berbeda |
| Upload lampiran gagal | `sudo chown -R 1000:1000 backend/uploads`; `client_max_body_size` di nginx host dan container |
| Push FCM tidak masuk | `backend/secrets/firebase-service-account.json` ada, path `GOOGLE_APPLICATION_CREDENTIALS` benar, log backend ada warning `[push]` |
| Rate limit mencatat IP yang salah | `TRUST_PROXY=2` di `.env` root (ada 2 hop: nginx host + nginx container) |
| Database tidak bisa diakses dari luar | Memang begitu: jangan buka port 5433 ke publik; untuk akses admin pakai SSH tunnel `ssh -L 5433:127.0.0.1:5433 user@server` |
