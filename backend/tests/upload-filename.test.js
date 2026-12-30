'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { createUploadFilename } = require('../src/utils/uploadFilename');

test('nama file sanitasi spasi dan tanda baca pada NIP serta nama', () => {
  const filename = createUploadFilename({
    prefix: 'sakit',
    nip: '3124510004',
    name: 'Fernandhito, Dian-Pratama!',
    mimeType: 'application/pdf',
    now: new Date('2026-12-30T02:59:12Z'),
  });

  assert.match(
    filename,
    /^sakit_3124510004_fernandhito-dian-pratama_20261230-095912_[a-f0-9]{6}\.pdf$/,
  );
});

test('nama file menghapus pola path traversal', () => {
  const filename = createUploadFilename({
    prefix: 'izin',
    nip: '../31245/10004',
    name: '../..//Fernandhito',
    mimeType: 'image/png',
  });

  assert.match(filename, /^izin_31245-10004_fernandhito_/);
  assert.equal(filename.includes('..'), false);
  assert.equal(filename.includes('/'), false);
});

test('nama file membatasi nama setelah sanitasi menjadi 40 karakter', () => {
  const filename = createUploadFilename({
    prefix: 'foto',
    nip: '12345',
    name: 'A'.repeat(60),
    mimeType: 'image/jpeg',
  });

  assert.match(filename, /^foto_12345_a{40}_\d{8}-\d{6}_[a-f0-9]{6}\.jpg$/);
});

test('timestamp nama file mengikuti pergantian hari tengah malam WIB', () => {
  const beforeMidnight = createUploadFilename({
    prefix: 'cuti',
    nip: '12345',
    name: 'Pegawai',
    mimeType: 'application/pdf',
    now: new Date('2026-12-31T16:59:59Z'),
  });
  const afterMidnight = createUploadFilename({
    prefix: 'foto',
    nip: '12345',
    name: 'Pegawai',
    mimeType: 'image/jpeg',
    now: new Date('2026-12-31T17:00:00Z'),
  });

  assert.match(beforeMidnight, /_20261231-235959_[a-f0-9]{6}\.pdf$/);
  assert.match(afterMidnight, /_20270101-000000_[a-f0-9]{6}\.jpg$/);
});
