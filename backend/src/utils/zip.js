'use strict';

// Penulis & pembaca arsip ZIP minimal berbasis modul bawaan Node (`zlib`),
// supaya fitur backup ZIP tidak memerlukan dependency tambahan. Mendukung
// metode "store" (0) dan "deflate" (8) serta verifikasi CRC32. Tidak mendukung
// ZIP64 (ukuran arsip >= 4 GB) - arsip backup aplikasi jauh di bawah itu.

const zlib = require('zlib');

const SIG_LOCAL = 0x04034b50;
const SIG_CENTRAL = 0x02014b50;
const SIG_EOCD = 0x06054b50;
const FLAG_UTF8 = 0x0800;

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buffer) {
  let crc = 0xffffffff;
  for (let i = 0; i < buffer.length; i += 1) {
    crc = CRC_TABLE[(crc ^ buffer[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function dosDateTime(date) {
  const d = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  const time =
    (d.getHours() << 11) | (d.getMinutes() << 5) | Math.floor(d.getSeconds() / 2);
  const day =
    ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
  return { time: time & 0xffff, date: day & 0xffff };
}

/**
 * Membuat arsip ZIP dari daftar entri.
 * @param {Array<{path: string, data: Buffer|string, mtime?: Date}>} entries
 * @returns {Buffer}
 */
function createZip(entries) {
  if (!Array.isArray(entries)) throw new Error('Daftar entri ZIP tidak valid.');
  if (entries.length > 0xffff) throw new Error('Jumlah entri ZIP melebihi batas.');

  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const name = String(entry.path || '').replace(/\\/g, '/');
    if (!name || name.startsWith('/') || name.split('/').includes('..')) {
      throw new Error(`Path entri ZIP tidak aman: ${name}`);
    }
    const nameBuf = Buffer.from(name, 'utf8');
    const raw =
      entry.data === undefined || entry.data === null
        ? Buffer.alloc(0)
        : Buffer.isBuffer(entry.data)
          ? entry.data
          : Buffer.from(String(entry.data), 'utf8');

    const deflated = zlib.deflateRawSync(raw);
    const useDeflate = deflated.length < raw.length;
    const payload = useDeflate ? deflated : raw;
    const method = useDeflate ? 8 : 0;
    const crc = crc32(raw);
    const { time, date } = dosDateTime(entry.mtime);

    const localHeader = Buffer.alloc(30);
    localHeader.writeUInt32LE(SIG_LOCAL, 0);
    localHeader.writeUInt16LE(20, 4); // versi minimum
    localHeader.writeUInt16LE(FLAG_UTF8, 6);
    localHeader.writeUInt16LE(method, 8);
    localHeader.writeUInt16LE(time, 10);
    localHeader.writeUInt16LE(date, 12);
    localHeader.writeUInt32LE(crc, 14);
    localHeader.writeUInt32LE(payload.length, 18);
    localHeader.writeUInt32LE(raw.length, 22);
    localHeader.writeUInt16LE(nameBuf.length, 26);
    localHeader.writeUInt16LE(0, 28);

    const centralHeader = Buffer.alloc(46);
    centralHeader.writeUInt32LE(SIG_CENTRAL, 0);
    centralHeader.writeUInt16LE(20, 4); // versi pembuat
    centralHeader.writeUInt16LE(20, 6); // versi minimum
    centralHeader.writeUInt16LE(FLAG_UTF8, 8);
    centralHeader.writeUInt16LE(method, 10);
    centralHeader.writeUInt16LE(time, 12);
    centralHeader.writeUInt16LE(date, 14);
    centralHeader.writeUInt32LE(crc, 16);
    centralHeader.writeUInt32LE(payload.length, 20);
    centralHeader.writeUInt32LE(raw.length, 24);
    centralHeader.writeUInt16LE(nameBuf.length, 28);
    centralHeader.writeUInt16LE(0, 30); // extra
    centralHeader.writeUInt16LE(0, 32); // komentar
    centralHeader.writeUInt16LE(0, 34); // disk awal
    centralHeader.writeUInt16LE(0, 36); // atribut internal
    centralHeader.writeUInt32LE(0, 38); // atribut eksternal
    centralHeader.writeUInt32LE(offset, 42);

    localParts.push(localHeader, nameBuf, payload);
    centralParts.push(centralHeader, nameBuf);

    offset += localHeader.length + nameBuf.length + payload.length;
    if (offset > 0xffffffff) throw new Error('Arsip ZIP terlalu besar (butuh ZIP64).');
  }

  const centralSize = centralParts.reduce((sum, b) => sum + b.length, 0);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(SIG_EOCD, 0);
  eocd.writeUInt16LE(0, 4); // disk
  eocd.writeUInt16LE(0, 6); // disk pusat direktori
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(centralSize, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20); // panjang komentar

  return Buffer.concat([...localParts, ...centralParts, eocd]);
}

/**
 * Membaca arsip ZIP menjadi daftar entri { path, data }.
 * @param {Buffer} buffer
 * @returns {Array<{path: string, data: Buffer}>}
 */
function readZip(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) {
    throw new Error('File bukan arsip ZIP yang valid.');
  }

  // Cari End Of Central Directory dari belakang (komentar maksimum 65535 byte).
  let eocdPos = -1;
  const minPos = Math.max(0, buffer.length - 22 - 0xffff);
  for (let i = buffer.length - 22; i >= minPos; i -= 1) {
    if (buffer.readUInt32LE(i) === SIG_EOCD) {
      eocdPos = i;
      break;
    }
  }
  if (eocdPos < 0) throw new Error('Arsip ZIP rusak: penanda akhir tidak ditemukan.');

  const total = buffer.readUInt16LE(eocdPos + 10);
  const centralSize = buffer.readUInt32LE(eocdPos + 12);
  const centralOffset = buffer.readUInt32LE(eocdPos + 16);
  if (centralOffset + centralSize > buffer.length) {
    throw new Error('Arsip ZIP rusak: direktori pusat di luar batas file.');
  }

  const entries = [];
  let pos = centralOffset;
  for (let i = 0; i < total; i += 1) {
    if (pos + 46 > buffer.length || buffer.readUInt32LE(pos) !== SIG_CENTRAL) {
      throw new Error('Arsip ZIP rusak: entri direktori pusat tidak valid.');
    }
    const method = buffer.readUInt16LE(pos + 10);
    const expectedCrc = buffer.readUInt32LE(pos + 16);
    const compSize = buffer.readUInt32LE(pos + 20);
    const uncompSize = buffer.readUInt32LE(pos + 24);
    const nameLen = buffer.readUInt16LE(pos + 28);
    const extraLen = buffer.readUInt16LE(pos + 30);
    const commentLen = buffer.readUInt16LE(pos + 32);
    const localOffset = buffer.readUInt32LE(pos + 42);
    const name = buffer
      .toString('utf8', pos + 46, pos + 46 + nameLen)
      .replace(/\\/g, '/');
    pos += 46 + nameLen + extraLen + commentLen;

    if (compSize === 0xffffffff || uncompSize === 0xffffffff || localOffset === 0xffffffff) {
      throw new Error('Arsip ZIP memakai ZIP64 yang tidak didukung.');
    }
    if (name.endsWith('/')) continue; // folder kosong, abaikan

    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== SIG_LOCAL) {
      throw new Error(`Arsip ZIP rusak: header lokal "${name}" tidak valid.`);
    }
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    if (dataStart + compSize > buffer.length) {
      throw new Error(`Arsip ZIP rusak: isi "${name}" terpotong.`);
    }
    const payload = buffer.subarray(dataStart, dataStart + compSize);

    let data;
    if (method === 0) {
      data = Buffer.from(payload);
    } else if (method === 8) {
      try {
        data = zlib.inflateRawSync(payload);
      } catch {
        throw new Error(`Arsip ZIP rusak: gagal membuka kompresi "${name}".`);
      }
    } else {
      throw new Error(`Metode kompresi ${method} pada "${name}" tidak didukung.`);
    }

    if (data.length !== uncompSize || crc32(data) !== expectedCrc) {
      throw new Error(`Arsip ZIP rusak: isi "${name}" tidak cocok dengan checksum.`);
    }

    entries.push({ path: name, data });
  }

  return entries;
}

function isZipBuffer(buffer) {
  return (
    Buffer.isBuffer(buffer) &&
    buffer.length >= 4 &&
    buffer[0] === 0x50 &&
    buffer[1] === 0x4b &&
    (buffer[2] === 0x03 && buffer[3] === 0x04)
  );
}

module.exports = { createZip, readZip, isZipBuffer, crc32 };
