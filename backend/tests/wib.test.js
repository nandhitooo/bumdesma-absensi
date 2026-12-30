'use strict';

// Uji helper tanggal/jam WIB. Jalankan dengan TZ=UTC dan TZ=Asia/Jakarta
// untuk memastikan hasil tidak bergantung pada zona waktu server.
const { test } = require('node:test');
const assert = require('node:assert/strict');

const wib = require('../src/utils/wib');
const reportData = require('../src/utils/attendanceReportData');

test('todayDateOnly memakai kalender WIB untuk Desember, Januari, Februari', () => {
  // 30 Nov 2026 17:30 UTC = 1 Des 2026 00:30 WIB
  assert.equal(
    wib.todayDateOnly(new Date('2026-11-30T17:30:00Z')),
    '2026-12-01',
  );
  // 31 Des 2026 16:59:59 UTC masih 31 Des 2026 di WIB
  assert.equal(
    wib.todayDateOnly(new Date('2026-12-31T16:59:59Z')),
    '2026-12-31',
  );
  // 31 Des 2026 17:30 UTC = 1 Jan 2027 00:30 WIB
  assert.equal(
    wib.todayDateOnly(new Date('2026-12-31T17:30:00Z')),
    '2027-01-01',
  );
  // 31 Jan 2027 17:30 UTC = 1 Feb 2027 00:30 WIB
  assert.equal(
    wib.todayDateOnly(new Date('2027-01-31T17:30:00Z')),
    '2027-02-01',
  );
});

test('formatTime menampilkan HH:mm WIB, termasuk 00:30 WIB', () => {
  // 00:30 WIB = 17:30 UTC hari sebelumnya
  const instant = new Date('2026-11-30T17:30:00Z');
  assert.equal(wib.formatWibTime(instant), '00:30');
  assert.equal(reportData.formatTime(instant), '00:30');
  assert.equal(wib.formatWibTime(new Date('2026-12-01T00:00:00Z')), '07:00');
  assert.equal(wib.formatWibTime(new Date('2026-12-01T16:59:00Z')), '23:59');
  assert.equal(wib.formatWibTime(null), '');
});

test('combineDateAndTimeWib membentuk instant +07:00, bukan TZ server', () => {
  const d = wib.combineDateAndTimeWib('2026-12-01', '08:00:00');
  assert.equal(d.toISOString(), '2026-12-01T01:00:00.000Z');
  assert.equal(wib.formatWibTime(d), '08:00');

  const early = wib.combineDateAndTimeWib('2026-12-01', '00:30');
  assert.equal(early.toISOString(), '2026-11-30T17:30:00.000Z');
  assert.equal(wib.formatWibTime(early), '00:30');
  assert.equal(wib.combineDateAndTimeWib('2026-12-01', ''), null);
});

test('rentang bulan Desember 2026, Januari, dan Februari', () => {
  assert.deepEqual(wib.monthRangeDateOnly(2026, 12), {
    start: '2026-12-01',
    end: '2026-12-31',
  });
  assert.deepEqual(wib.monthRangeDateOnly(2027, 1), {
    start: '2027-01-01',
    end: '2027-01-31',
  });
  assert.deepEqual(wib.monthRangeDateOnly(2027, 2), {
    start: '2027-02-01',
    end: '2027-02-28',
  });
  assert.equal(wib.daysInMonth(2028, 2), 29);
});

test('rentang mingguan Senin s/d Minggu dan penambahan hari', () => {
  // 30 Des 2026 = Rabu -> Senin 28 Des s/d Minggu 3 Jan 2027
  assert.equal(wib.weekdayOfDateOnly('2026-12-30'), 3);
  assert.equal(wib.startOfWeekDateOnly('2026-12-30'), '2026-12-28');
  assert.equal(wib.endOfWeekDateOnly('2026-12-30'), '2027-01-03');
  // 3 Jan 2027 = Minggu -> tetap minggu yang sama
  assert.equal(wib.startOfWeekDateOnly('2027-01-03'), '2026-12-28');
  assert.equal(wib.addDaysDateOnly('2026-12-31', 1), '2027-01-01');
  assert.equal(wib.addDaysDateOnly('2027-01-31', 1), '2027-02-01');
});

test('timestamp nama file backup memakai WIB', () => {
  assert.equal(
    wib.formatWibTimestamp(new Date('2026-12-31T17:30:45Z')),
    '2027-01-01-00-30-45',
  );
  assert.equal(
    wib.formatWibTimestamp(new Date('2027-01-31T17:30:45Z')),
    '2027-02-01-00-30-45',
  );
});
