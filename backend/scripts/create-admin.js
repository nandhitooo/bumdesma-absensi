#!/usr/bin/env node
/**
 * Membuat akun Admin atau Pimpinan pertama TANPA password default.
 *
 * Jalankan dari folder backend (atau lewat Docker Compose):
 *
 *   node scripts/create-admin.js --username admin --name "Administrator" --role admin
 *   ADMIN_PASSWORD='rahasia-panjang-anda' node scripts/create-admin.js --username pimpinan --role pimpinan
 *
 * Aturan:
 *   - Password diambil dari --password, lalu env ADMIN_PASSWORD. Kalau keduanya
 *     kosong, script membuat password acak yang kuat dan mencetaknya SEKALI.
 *   - Akun dibuat dengan is_first_login = true, jadi pemilik akun wajib
 *     mengganti password saat login pertama di website.
 *   - Password minimal 10 karakter.
 *   - Script menolak username yang sudah ada (termasuk yang sudah di-soft-delete).
 */
require("dotenv").config();
const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const { sequelize, AdminAccount } = require("../src/models");

const MIN_PASSWORD_LENGTH = 10;
const ROLES = ["admin", "pimpinan"];

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (!token.startsWith("--")) continue;
    const key = token.slice(2);
    const next = argv[i + 1];
    if (next !== undefined && !next.startsWith("--")) {
      args[key] = next;
      i += 1;
    } else {
      args[key] = true;
    }
  }
  return args;
}

function generatePassword() {
  // 18 karakter acak yang aman dibaca (tanpa karakter mirip seperti 0/O, 1/l)
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(18);
  let out = "";
  for (const b of bytes) out += alphabet[b % alphabet.length];
  return out;
}

function fail(message) {
  console.error(`❌ ${message}`);
  process.exit(1);
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const username = typeof args.username === "string" ? args.username.trim() : "";
  const name =
    typeof args.name === "string" && args.name.trim()
      ? args.name.trim()
      : username;
  const role = typeof args.role === "string" ? args.role.trim() : "admin";

  if (!username) {
    fail(
      'Username wajib diisi. Contoh: node scripts/create-admin.js --username admin --name "Administrator" --role admin',
    );
  }
  if (!ROLES.includes(role)) {
    fail("--role harus 'admin' atau 'pimpinan'.");
  }

  let password =
    (typeof args.password === "string" && args.password) ||
    process.env.ADMIN_PASSWORD ||
    "";
  let generated = false;
  if (!password) {
    password = generatePassword();
    generated = true;
  }
  if (password.length < MIN_PASSWORD_LENGTH) {
    fail(`Password minimal ${MIN_PASSWORD_LENGTH} karakter.`);
  }

  const existing = await AdminAccount.findOne({
    where: { username },
    paranoid: false,
  });
  if (existing) {
    fail(`Username "${username}" sudah terdaftar. Pilih username lain.`);
  }

  const hashed = await bcrypt.hash(password, 10);
  const account = await AdminAccount.create({
    username,
    name,
    role,
    password: hashed,
    is_first_login: true,
  });

  console.log("✅ Akun berhasil dibuat:");
  console.log(`   Username : ${account.username}`);
  console.log(`   Nama     : ${account.name}`);
  console.log(`   Role     : ${account.role}`);
  console.log("   Wajib ganti password saat login pertama.");
  if (generated) {
    console.log("");
    console.log("   Password sementara (catat sekarang, tidak ditampilkan lagi):");
    console.log(`   ${password}`);
  }
}

main()
  .catch((err) => {
    console.error(`❌ Gagal membuat akun: ${err.message}`);
    process.exitCode = 1;
  })
  .finally(async () => {
    try {
      await sequelize.close();
    } catch {
      // abaikan: koneksi mungkin memang belum terbuka
    }
  });
