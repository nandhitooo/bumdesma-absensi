const bcrypt = require('bcryptjs');
const { AdminAccount } = require('../models');
const { failure } = require('../utils/response');
const { ROLES } = require('../utils/constants');

/**
 * Wajib konfirmasi password akun admin yang sedang login untuk aksi
 * konfigurasi sensitif (ubah pengaturan, generate QR, restore backup,
 * ubah rotasi piket).
 *
 * Password dibaca dari body field `adminPassword` dan diverifikasi dengan
 * bcrypt terhadap hash akun di tabel admin_accounts. Password salah atau
 * kosong dibalas 403 (bukan 401) supaya interceptor frontend tidak
 * menganggap sesi kedaluwarsa dan me-logout pengguna. Password tidak pernah
 * dicatat ke log.
 *
 * Dipasang SETELAH authenticate/authorize(ADMIN) dan, untuk route multipart,
 * setelah multer supaya field teks sudah masuk ke req.body.
 */
async function requireAdminPassword(req, res, next) {
  try {
    if (!req.user || req.user.role !== ROLES.ADMIN || req.actorType !== ROLES.ADMIN) {
      return failure(res, {
        statusCode: 403,
        message: 'Hanya Admin yang dapat melakukan aksi ini.',
      });
    }

    const rawPassword = req.body ? req.body.adminPassword : undefined;
    const password = typeof rawPassword === 'string' ? rawPassword : '';

    if (!password) {
      return failure(res, {
        statusCode: 403,
        message: 'Password admin wajib diisi untuk konfirmasi.',
      });
    }

    const admin = await AdminAccount.findByPk(req.user.id);
    if (!admin) {
      return failure(res, {
        statusCode: 403,
        message: 'Akun admin tidak ditemukan.',
      });
    }

    const valid = await bcrypt.compare(password, admin.password);
    if (!valid) {
      return failure(res, {
        statusCode: 403,
        message: 'Password admin tidak sesuai.',
      });
    }

    // Buang dari body supaya tidak ikut terbaca/tercatat controller.
    delete req.body.adminPassword;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = { requireAdminPassword };
