const fs = require('fs');
const path = require('path');
const { Sequelize } = require('sequelize');
const sequelize = require('../config/database');
const { success, failure } = require('../utils/response');
const { logActivity } = require('../utils/activityLogger');
const { invalidateSettingsCache } = require('../utils/settingsHelper');
const { formatWibTimestamp, getWibParts, pad2 } = require('../utils/wib');
const { createZip, readZip, isZipBuffer } = require('../utils/zip');

// Nama tabel fisik yang ikut di-backup, urut mengikuti ketergantungan FK
// (parent dulu) supaya restore bisa langsung jalan secara berurutan.
// `piket_swaps` WAJIB ada di sini: FK-nya ke piket_schedules/users bersifat
// ON DELETE CASCADE, jadi tanpa barisnya restore akan menghapus swap lewat
// cascade tanpa pernah mengembalikannya (data tukar jadwal hilang diam-diam).
const BACKUP_TABLES = [
  'admin_accounts',
  'users',
  'work_schedules',
  'system_settings',
  'qr_codes',
  'attendances',
  'leaves',
  'piket_schedules',
  'piket_swaps',
  'notifications',
  'push_tokens',
  'activity_logs',
];

// Penanda format file backup. Restore memakainya untuk memastikan file berasal
// dari skema yang kompatibel, dan supaya perubahan format di masa depan bisa
// dideteksi alih-alih ditebak dari bentuk datanya.
const BACKUP_FORMAT = 'bumdesma-absensi-backup';
// v2 = menyertakan tabel `piket_swaps` dan men-serialisasi kolom JSONB.
// File lama (v1 / tanpa penanda) tetap bisa dibaca; tabel yang tidak ada di
// dalam file tidak akan disentuh saat restore.
const BACKUP_FORMAT_VERSION = 2;

// Folder uploads (foto profil, surat izin, QR code) relatif terhadap root backend.
const UPLOADS_ROOT = path.join(__dirname, '..', '..', 'uploads');

// Penanda arsip backup ZIP: manifest.json + database/<tabel>.json + uploads/...
const BACKUP_ZIP_FORMAT = 'bumdesma-absensi-backup-zip';
const BACKUP_ZIP_VERSION = 1;

// Kolom tabel yang menyimpan path file di bawah /uploads. Dipakai untuk
// mendeteksi file yang tercatat di database tetapi hilang dari disk.
const UPLOAD_REF_COLUMNS = [
  { table: 'users', column: 'photo_url' },
  { table: 'leaves', column: 'file_lampiran' },
  { table: 'qr_codes', column: 'image_path' },
];

// Nama file backup ZIP, mis. backup-bumdesma-20270101-1430.zip (WIB).
function backupZipFileName(now = new Date()) {
  const p = getWibParts(now);
  return `backup-bumdesma-${p.year}${pad2(p.month)}${pad2(p.day)}-${pad2(
    p.hour,
  )}${pad2(p.minute)}.zip`;
}

// Membaca seluruh tabel backup. Dilempar ke pemanggil bila query gagal.
async function readAllTables() {
  const data = {};
  for (const table of BACKUP_TABLES) {
    const [rows] = await sequelize.query(`SELECT * FROM "${table}"`);
    data[table] = rows;
  }
  return data;
}

// Daftar seluruh file di folder uploads secara rekursif. Path di dalam arsip
// mempertahankan struktur relatifnya (mis. uploads/foto-profil/xxx.jpg).
function listUploadFiles(dir, prefix = '') {
  const files = [];
  if (!fs.existsSync(dir)) return files;
  const entries = fs
    .readdirSync(dir, { withFileTypes: true })
    .sort((a, b) => a.name.localeCompare(b.name));
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      files.push(...listUploadFiles(fullPath, relPath));
    } else if (entry.isFile()) {
      const stat = fs.statSync(fullPath);
      files.push({
        zipPath: `uploads/${relPath}`,
        fullPath,
        size: stat.size,
        mtime: stat.mtime,
      });
    }
  }
  return files;
}

// Normalisasi path file dari kolom DB menjadi path relatif gaya arsip
// ("uploads/..."). Nilai di luar /uploads diabaikan.
function normalizeUploadRef(value) {
  if (typeof value !== 'string') return null;
  let ref = value.trim();
  if (ref.startsWith('/')) ref = ref.slice(1);
  if (!ref.startsWith('uploads/')) return null;
  return ref;
}

// File yang tercatat di database tetapi tidak ada di disk -> dicatat di
// manifest supaya Admin tahu ada lampiran/foto yang hilang.
function findMissingUploadReferences(data, existingPaths) {
  const missing = [];
  for (const { table, column } of UPLOAD_REF_COLUMNS) {
    const rows = data[table];
    if (!Array.isArray(rows)) continue;
    for (const row of rows) {
      const ref = normalizeUploadRef(row[column]);
      if (!ref) continue;
      if (!existingPaths.has(ref)) {
        missing.push({ path: ref, table, column, row_id: row.id ?? null });
      }
    }
  }
  return missing;
}

// Mengubah path relatif di dalam arsip (uploads/...) menjadi path absolut yang
// aman ditulis di bawah UPLOADS_ROOT. Mengembalikan null bila path mencurigakan.
function resolveUploadTarget(zipPath) {
  const rel = zipPath.slice('uploads/'.length);
  if (!rel) return null;
  const target = path.resolve(UPLOADS_ROOT, rel);
  const rootWithSep = path.resolve(UPLOADS_ROOT) + path.sep;
  return target.startsWith(rootWithSep) ? target : null;
}

// GET /api/backup/export-zip  (Admin - unduh backup ZIP: database + uploads)
// Isi arsip:
//   manifest.json          waktu, daftar tabel + jumlah baris, daftar file +
//                          ukuran, dan file DB yang hilang dari disk
//   database/<tabel>.json  seluruh baris tiap tabel
//   uploads/...            seluruh file upload dengan path relatif tetap
// Tidak memuat .env, kunci rahasia, node_modules, atau kode sumber.
const exportBackupZip = async (req, res) => {
  const generatedAt = new Date();

  let data;
  try {
    data = await readAllTables();
  } catch (err) {
    return failure(res, {
      statusCode: 500,
      message: `Gagal membaca tabel untuk backup: ${err.message}`,
    });
  }

  let uploadFiles;
  try {
    uploadFiles = listUploadFiles(UPLOADS_ROOT);
  } catch (err) {
    return failure(res, {
      statusCode: 500,
      message: `Gagal membaca folder uploads: ${err.message}`,
    });
  }

  const existingPaths = new Set(uploadFiles.map((f) => f.zipPath));
  const missingFiles = findMissingUploadReferences(data, existingPaths);

  const manifest = {
    app: 'BUMDESMA Podo Rukun LKD - Sistem Absensi',
    format: BACKUP_ZIP_FORMAT,
    version: BACKUP_ZIP_VERSION,
    generated_at: generatedAt.toISOString(),
    generated_by: req.user?.name || 'unknown',
    tables: BACKUP_TABLES.map((table) => ({
      name: table,
      file: `database/${table}.json`,
      rows: data[table].length,
    })),
    files: uploadFiles.map((f) => ({ path: f.zipPath, size: f.size })),
    total_files: uploadFiles.length,
    total_size: uploadFiles.reduce((sum, f) => sum + f.size, 0),
    missing_files: missingFiles,
  };

  let zipBuffer;
  try {
    const entries = [
      {
        path: 'manifest.json',
        data: Buffer.from(JSON.stringify(manifest, null, 2), 'utf8'),
        mtime: generatedAt,
      },
      ...BACKUP_TABLES.map((table) => ({
        path: `database/${table}.json`,
        data: Buffer.from(JSON.stringify(data[table], null, 2), 'utf8'),
        mtime: generatedAt,
      })),
      ...uploadFiles.map((file) => ({
        path: file.zipPath,
        data: fs.readFileSync(file.fullPath),
        mtime: file.mtime,
      })),
    ];
    zipBuffer = createZip(entries);
  } catch (err) {
    return failure(res, {
      statusCode: 500,
      message: `Gagal membuat arsip backup ZIP: ${err.message}`,
    });
  }

  await logActivity(
    req,
    'EXPORT_BACKUP',
    'Admin mengunduh backup data sistem (ZIP: database + uploads)',
  );

  const fileName = backupZipFileName(generatedAt);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${fileName}"`,
  );
  res.setHeader('Content-Length', zipBuffer.length);
  return res.status(200).send(zipBuffer);
};

// GET /api/backup/export  (Admin - unduh backup JSON seluruh data)
// Mengembalikan file JSON berisi seluruh isi tabel (termasuk password hash,
// karena ini backup penuh untuk pemulihan bencana). File cukup sensitif:
// hanya Admin yang boleh mengunduh.
const exportBackup = async (req, res) => {
  const backup = {
    meta: {
      app: 'BUMDESMA Podo Rukun LKD - Sistem Absensi',
      format: BACKUP_FORMAT,
      version: BACKUP_FORMAT_VERSION,
      generated_at: new Date().toISOString(),
      generated_by: req.user?.name || 'unknown',
      tables: BACKUP_TABLES,
    },
    data: {},
  };

  try {
    backup.data = await readAllTables();
  } catch (err) {
    return failure(res, {
      statusCode: 500,
      message: `Gagal membaca tabel untuk backup: ${err.message}`,
    });
  }

  await logActivity(req, 'EXPORT_BACKUP', 'Admin mengunduh backup data sistem');

  const fileName = `backup-bumdesma-${formatWibTimestamp(new Date())}.json`;

  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${fileName}"`,
  );
  return res.status(200).send(JSON.stringify(backup, null, 2));
};

// POST /api/backup/restore  (Admin - pulihkan data dari file backup JSON)
// PROSES DESTRUKTIF: seluruh baris pada tabel tujuan DIHAPUS dulu, lalu
// diisi ulang dari isi file. Semuanya berjalan dalam satu transaksi - kalau
// ada kegagalan di tengah jalan, database kembali ke kondisi semula.
// Wajib mengirim field `confirm` bernilai "RESTORE" sebagai konfirmasi
// eksplisit dari user, selain sudah dilindungi authorize(ADMIN) di route.
const RESTORE_CONFIRM_TEXT = 'RESTORE';

// Kolom bertipe JSON/JSONB dikembalikan oleh `sequelize.query('SELECT * ...')`
// sebagai object JS (mis. notifications.data -> { piketScheduleId, tanggal }),
// tetapi queryInterface.bulkInsert() meng-escape nilai mentah lewat
// SqlString.escape() yang tidak mengenal object dan melempar:
//   Invalid value { tanggal: ..., piketScheduleId: ... }
// Akibatnya seluruh transaksi restore rollback. Serialisasi nilai kolom JSON ke
// string dulu supaya Postgres menerimanya sebagai literal untuk tipe jsonb.
async function jsonColumnsFor(queryInterface, table, transaction) {
  const description = await queryInterface.describeTable(table, { transaction });
  return Object.entries(description)
    .filter(
      ([, def]) =>
        typeof def.type === 'string' && def.type.toUpperCase().includes('JSON'),
    )
    .map(([column]) => column);
}

function serializeJsonColumns(row, columns) {
  const copy = { ...row };
  for (const column of columns) {
    const value = copy[column];
    if (
      value !== null &&
      value !== undefined &&
      typeof value === 'object' &&
      !(value instanceof Date) &&
      !Buffer.isBuffer(value)
    ) {
      copy[column] = JSON.stringify(value);
    }
  }
  return copy;
}

const restoreBackup = async (req, res) => {
  // req.file diisi multer (memoryStorage) dari route.
  if (!req.file || !req.file.buffer) {
    return failure(res, {
      statusCode: 422,
      message: 'File backup JSON wajib diunggah.',
    });
  }

  if ((req.body?.confirm || '').trim().toUpperCase() !== RESTORE_CONFIRM_TEXT) {
    return failure(res, {
      statusCode: 422,
      message: `Konfirmasi wajib diisi dengan teks "${RESTORE_CONFIRM_TEXT}" untuk melakukan restore.`,
    });
  }

  // Dua bentuk file backup diterima: arsip ZIP baru (manifest.json +
  // database/*.json + uploads/...) dan file JSON lama (meta + data).
  let backup;
  let zipUploadEntries = null;

  if (isZipBuffer(req.file.buffer)) {
    let entries;
    try {
      entries = readZip(req.file.buffer);
    } catch (err) {
      return failure(res, { statusCode: 422, message: err.message });
    }

    const manifestEntry = entries.find((e) => e.path === 'manifest.json');
    if (!manifestEntry) {
      return failure(res, {
        statusCode: 422,
        message: 'Arsip backup tidak memuat manifest.json.',
      });
    }

    let manifest;
    try {
      manifest = JSON.parse(manifestEntry.data.toString('utf8'));
    } catch {
      return failure(res, {
        statusCode: 422,
        message: 'manifest.json di dalam arsip bukan JSON yang valid.',
      });
    }
    if (
      !manifest ||
      typeof manifest !== 'object' ||
      manifest.format !== BACKUP_ZIP_FORMAT
    ) {
      return failure(res, {
        statusCode: 422,
        message: `Format file backup tidak dikenali: ${manifest?.format ?? 'tanpa penanda format'}.`,
      });
    }

    const zipVersion = Number(manifest.version);
    if (Number.isFinite(zipVersion) && zipVersion > BACKUP_ZIP_VERSION) {
      return failure(res, {
        statusCode: 422,
        message: `File backup dibuat oleh versi aplikasi yang lebih baru (v${zipVersion} > v${BACKUP_ZIP_VERSION}). Perbarui aplikasi sebelum restore.`,
      });
    }

    const zipData = {};
    for (const entry of entries) {
      if (!entry.path.startsWith('database/')) continue;
      const name = entry.path.slice('database/'.length);
      if (name.includes('/') || !name.endsWith('.json')) {
        return failure(res, {
          statusCode: 422,
          message: `File database tidak dikenal di dalam arsip: ${entry.path}.`,
        });
      }
      const table = name.slice(0, -'.json'.length);
      if (!BACKUP_TABLES.includes(table)) {
        return failure(res, {
          statusCode: 422,
          message: `File backup memuat tabel yang tidak dikenal: ${table}.`,
        });
      }
      let rows;
      try {
        rows = JSON.parse(entry.data.toString('utf8'));
      } catch {
        return failure(res, {
          statusCode: 422,
          message: `File ${entry.path} di dalam arsip bukan JSON yang valid.`,
        });
      }
      if (!Array.isArray(rows)) {
        return failure(res, {
          statusCode: 422,
          message: `File ${entry.path} harus berisi array baris.`,
        });
      }
      zipData[table] = rows;
    }
    if (Object.keys(zipData).length === 0) {
      return failure(res, {
        statusCode: 422,
        message: 'Arsip backup tidak memuat file database/*.json.',
      });
    }

    zipUploadEntries = entries.filter((e) => e.path.startsWith('uploads/'));
    backup = {
      meta: {
        format: BACKUP_FORMAT,
        version: BACKUP_FORMAT_VERSION,
        generated_at: manifest.generated_at || null,
      },
      data: zipData,
    };
  } else {
    try {
      backup = JSON.parse(req.file.buffer.toString('utf8'));
    } catch {
      return failure(res, {
        statusCode: 422,
        message: 'File bukan JSON yang valid.',
      });
    }

    if (!backup || backup.meta == null || typeof backup.data !== 'object' || backup.data == null) {
      return failure(res, {
        statusCode: 422,
        message: 'Struktur file backup tidak dikenali (butuh bagian meta & data).',
      });
    }

    const unknownTables = Object.keys(backup.data).filter(
      (t) => !BACKUP_TABLES.includes(t),
    );
    if (unknownTables.length > 0) {
      return failure(res, {
        statusCode: 422,
        message: `File backup memuat tabel yang tidak dikenal: ${unknownTables.join(', ')}.`,
      });
    }

    // `format` absen = file lama (sebelum penanda format ada) -> tetap diterima.
    if (backup.meta.format != null && backup.meta.format !== BACKUP_FORMAT) {
      return failure(res, {
        statusCode: 422,
        message: `Format file backup tidak dikenali: ${backup.meta.format}.`,
      });
    }
  }

  const fileVersion = Number(backup.meta.version);
  if (Number.isFinite(fileVersion) && fileVersion > BACKUP_FORMAT_VERSION) {
    return failure(res, {
      statusCode: 422,
      message: `File backup dibuat oleh versi aplikasi yang lebih baru (v${fileVersion} > v${BACKUP_FORMAT_VERSION}). Perbarui aplikasi sebelum restore.`,
    });
  }

  // Sebuah file backup hanya mengganti tabel yang memang dibawanya. Tabel yang
  // tidak ada di file (mis. backup lama yang belum memuat `piket_swaps`) TIDAK
  // dihapus, supaya restore file lama tidak mengosongkan data yang tidak ada di
  // dalamnya. Tabel yang dikirim eksplisit sebagai [] tetap dikosongkan.
  const tablesInFile = BACKUP_TABLES.filter((t) => Array.isArray(backup.data[t]));
  const missingTables = BACKUP_TABLES.filter((t) => !Array.isArray(backup.data[t]));

  const restoredCounts = {};
  for (const table of missingTables) restoredCounts[table] = 0;

  try {
    await sequelize.transaction(async (t) => {
      const queryInterface = sequelize.getQueryInterface();

      // Hapus baris hanya pada tabel yang ada di file (anak dulu, induk
      // belakang) supaya FK tidak menghentikan proses. TRUNCATE ... CASCADE
      // juga bisa, tapi DELETE memberi perilaku yang sama di dalam transaksi
      // dan lebih aman terhadap tabel yang mungkin punya trigger.
      for (const table of [...tablesInFile].reverse()) {
        await sequelize.query(`DELETE FROM "${table}"`, { transaction: t });
      }

      // Isi ulang: induk dulu sesuai urutan BACKUP_TABLES.
      for (const table of tablesInFile) {
        const rows = backup.data[table];
        if (!Array.isArray(rows) || rows.length === 0) {
          restoredCounts[table] = 0;
          continue;
        }
        // bulkInsert menangani quoting kolom & konversi tipe (Date, dsb), tapi
        // tidak bisa meng-escape object -> kolom JSON/JSONB diserialisasi dulu.
        const jsonColumns = await jsonColumnsFor(queryInterface, table, t);
        const prepared =
          jsonColumns.length === 0
            ? rows
            : rows.map((row) => serializeJsonColumns(row, jsonColumns));
        await queryInterface.bulkInsert(table, prepared, { transaction: t });
        restoredCounts[table] = rows.length;
      }
    });
  } catch (err) {
    return failure(res, {
      statusCode: 500,
      message: `Restore gagal, database dikembalikan ke kondisi semula: ${err.message}`,
    });
  }

  // File upload dari arsip ZIP ditulis setelah database sukses dipulihkan.
  // File lama yang tidak ada di arsip dibiarkan (tidak dihapus).
  let restoredUploads = 0;
  const failedUploads = [];
  if (zipUploadEntries) {
    for (const entry of zipUploadEntries) {
      const target = resolveUploadTarget(entry.path);
      if (!target) {
        failedUploads.push({ path: entry.path, error: 'Path tidak aman.' });
        continue;
      }
      try {
        fs.mkdirSync(path.dirname(target), { recursive: true });
        fs.writeFileSync(target, entry.data);
        restoredUploads += 1;
      } catch (err) {
        failedUploads.push({ path: entry.path, error: err.message });
      }
    }
  }

  // system_settings baru saja diganti isinya; buang cache in-memory supaya
  // pembacaan berikutnya tidak memakai nilai lama sampai TTL 30 detik habis.
  invalidateSettingsCache();

  await logActivity(
    req,
    'RESTORE_BACKUP',
    `Admin memulihkan data sistem dari file backup (${req.file.originalname})`,
  );

  return success(res, {
    message:
      failedUploads.length > 0
        ? `Restore data berhasil, tetapi ${failedUploads.length} file upload gagal ditulis.`
        : 'Restore data berhasil.',
    data: {
      source_file: req.file.originalname,
      backup_format_version: Number.isFinite(fileVersion) ? fileVersion : null,
      backup_generated_at: backup.meta.generated_at || null,
      restored: restoredCounts,
      // Tabel yang tidak ada di file -> nilainya TIDAK disentuh (lihat komentar
      // di atas). Dikembalikan supaya admin tahu cakupan restore sesungguhnya.
      missing_tables: missingTables,
      // Khusus arsip ZIP: jumlah file upload yang dipulihkan / gagal ditulis.
      restored_uploads: restoredUploads,
      failed_uploads: failedUploads,
    },
  });
};

// GET /api/backup/stats  (Admin - ringkasan jumlah baris per tabel)
const backupStats = async (req, res) => {
  const stats = {};
  try {
    for (const table of BACKUP_TABLES) {
      const [rows] = await sequelize.query(
        `SELECT COUNT(*)::int AS count FROM "${table}"`,
      );
      stats[table] = rows[0]?.count ?? 0;
    }
  } catch (err) {
    return failure(res, {
      statusCode: 500,
      message: `Gagal membaca statistik tabel: ${err.message}`,
    });
  }

  return success(res, { data: { tables: stats, generated_at: new Date().toISOString() } });
};

module.exports = {
  exportBackup,
  exportBackupZip,
  backupStats,
  restoreBackup,
  BACKUP_TABLES,
  backupZipFileName,
};
