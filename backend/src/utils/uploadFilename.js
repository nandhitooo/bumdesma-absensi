'use strict';

const crypto = require('crypto');
const { getWibParts } = require('./wib');

const MIME_EXTENSION = Object.freeze({
  'application/pdf': '.pdf',
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/jpg': '.jpg',
  'application/msword': '.doc',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
    '.docx',
});

const ALLOWED_PREFIXES = new Set(['izin', 'sakit', 'cuti', 'foto']);

function sanitizePart(value, label, maxLength) {
  let result = String(value ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');

  if (maxLength) result = result.slice(0, maxLength).replace(/-+$/g, '');
  if (!result) throw new Error(`${label} tidak valid untuk nama file.`);
  return result;
}

function createUploadFilename({ prefix, nip, name, mimeType, now = new Date() }) {
  if (!ALLOWED_PREFIXES.has(prefix)) {
    throw new Error(`Jenis nama file tidak valid: ${prefix}`);
  }

  const extension = MIME_EXTENSION[mimeType];
  if (!extension) throw new Error(`MIME file tidak didukung: ${mimeType}`);

  const parts = getWibParts(now);
  if (!parts) throw new Error('Waktu nama file tidak valid.');

  const timestamp = `${String(parts.year).padStart(4, '0')}${String(
    parts.month,
  ).padStart(2, '0')}${String(parts.day).padStart(2, '0')}-${String(
    parts.hour,
  ).padStart(2, '0')}${String(parts.minute).padStart(2, '0')}${String(
    parts.second,
  ).padStart(2, '0')}`;
  const random = crypto.randomBytes(3).toString('hex');

  return `${prefix}_${sanitizePart(nip, 'NIP')}_${sanitizePart(
    name,
    'Nama',
    40,
  )}_${timestamp}_${random}${extension}`;
}

module.exports = { createUploadFilename, MIME_EXTENSION };
