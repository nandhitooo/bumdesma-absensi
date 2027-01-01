import { useEffect, useState } from "react";
import Topbar from "../components/Topbar";
import {
  IndonesianDatePicker,
  IndonesianMonthPicker,
} from "../components/IndonesianDatePickers";
import AktivitasLogCard from "../components/AktivitasLogCard";
import BackupCard from "../components/BackupCard";
import AdminPasswordModal from "../components/AdminPasswordModal";
import TimeInput24 from "../components/TimeInput24";
import Panel from "../components/Panel";
import Button from "../components/Button";
import Table from "../components/Table";
import StatusBadge from "../components/StatusBadge";
import api, { getErrorMessage, FILE_BASE_URL } from "../lib/api";
import {
  formatDateWithWeekdayShortID,
  formatWibDateTime,
  todayISO as todayWibISO,
} from "../lib/wib";
import { useAuth } from "../context/useAuth";
import { useModal } from "../context/useModal";

const inputClass =
  "h-9 w-full rounded-control border border-border bg-surface px-3 text-sm text-text placeholder:text-muted focus:border-primary disabled:bg-background disabled:text-muted";
const labelClass = "mb-1 block text-xs font-medium text-text-2";

function ModalWrapper({
  title,
  children,
  onClose,
  onSave,
  saving,
  saveLabel = "Simpan",
  savingLabel = "Menyimpan...",
  saveDisabled = false,
  maxWidthClass = "max-w-sm",
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
      <div
        className={`w-full ${maxWidthClass} max-h-[90vh] overflow-y-auto rounded-panel border border-border bg-surface p-5 shadow-overlay`}
      >
        <h2 className="mb-4 text-base font-semibold text-text">{title}</h2>
        {children}
        <div className="mt-5 flex gap-2">
          <Button
            onClick={onSave}
            disabled={saving || saveDisabled}
            className="flex-1"
          >
            {saving ? savingLabel : saveLabel}
          </Button>
          <Button
            variant="secondary"
            onClick={onClose}
            disabled={saving}
            className="flex-1"
          >
            Batal
          </Button>
        </div>
      </div>
    </div>
  );
}

// Jadwal kerja reguler (Senin-Jumat) dan piket (Sabtu) sekarang diedit
// terpisah lewat tombol "edit" di masing-masing baris tabel, bukan lewat
// satu form gabungan seperti sebelumnya.
function JadwalKerjaModal({ schedule, dayLabel, onClose, onSaved }) {
  const [masuk, setMasuk] = useState(schedule?.start_time?.slice(0, 5) || "");
  const [pulang, setPulang] = useState(schedule?.end_time?.slice(0, 5) || "");
  const [toleransi, setToleransi] = useState(
    schedule?.late_tolerance_minutes ?? 15,
  );
  const [askPassword, setAskPassword] = useState(false);

  return (
    <>
    <ModalWrapper
      title={`Jam Kerja - ${dayLabel}`}
      onClose={onClose}
      onSave={() => setAskPassword(true)}
      saving={false}
    >
      <div className="flex flex-col gap-3">
        <div>
          <label className={labelClass}>Jam Masuk</label>
          <TimeInput24
            value={masuk}
            onChange={setMasuk}
            ariaLabel="Jam Masuk"
          />
        </div>
        <div>
          <label className={labelClass}>Jam Pulang</label>
          <TimeInput24
            value={pulang}
            onChange={setPulang}
            ariaLabel="Jam Pulang"
          />
        </div>
        <div>
          <label className={labelClass}>
            Toleransi Keterlambatan (menit)
          </label>
          <input
            type="number"
            min="0"
            value={toleransi}
            onChange={(e) => setToleransi(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>
    </ModalWrapper>
    {askPassword && (
      <AdminPasswordModal
        message="Masukkan password admin untuk menyimpan jadwal kerja."
        confirmLabel="Simpan"
        onCancel={() => setAskPassword(false)}
        onAuthorized={async (adminPassword) => {
          await api.put(`/settings/work-schedule/${schedule.day_type}`, {
            start_time: `${masuk}:00`,
            end_time: `${pulang}:00`,
            late_tolerance_minutes: Number(toleransi),
            adminPassword,
          });
          onSaved();
        }}
      />
    )}
    </>
  );
}

// Koordinat kantor. Dipisah dari radius geofencing supaya masing-masing
// parameter bisa diubah tanpa perlu mengetik ulang parameter yang lain.
function LokasiModal({ settings, onClose, onSaved }) {
  const [lat, setLat] = useState(settings?.office_latitude ?? "");
  const [lng, setLng] = useState(settings?.office_longitude ?? "");
  const [askPassword, setAskPassword] = useState(false);

  return (
    <>
    <ModalWrapper
      title="Lokasi Kantor"
      onClose={onClose}
      onSave={() => setAskPassword(true)}
      saving={false}
    >
      <div className="flex flex-col gap-3">
        <div>
          <label className={labelClass}>Latitude</label>
          <input
            value={lat}
            onChange={(e) => setLat(e.target.value)}
            className={inputClass}
          />
        </div>
        <div>
          <label className={labelClass}>Longitude</label>
          <input
            value={lng}
            onChange={(e) => setLng(e.target.value)}
            className={inputClass}
          />
        </div>
      </div>
    </ModalWrapper>
    {askPassword && (
      <AdminPasswordModal
        message="Masukkan password admin untuk menyimpan lokasi kantor."
        confirmLabel="Simpan"
        onCancel={() => setAskPassword(false)}
        onAuthorized={async (adminPassword) => {
          await api.put("/settings", {
            office_latitude: lat,
            office_longitude: lng,
            adminPassword,
          });
          onSaved();
        }}
      />
    )}
    </>
  );
}

// Radius geofencing, terpisah dari koordinat kantor.
function RadiusModal({ settings, onClose, onSaved }) {
  const [radius, setRadius] = useState(settings?.geofence_radius_meters ?? "");
  const [askPassword, setAskPassword] = useState(false);

  return (
    <>
    <ModalWrapper
      title="Radius Geofencing"
      onClose={onClose}
      onSave={() => setAskPassword(true)}
      saving={false}
    >
      <div>
        <label className={labelClass}>Radius (meter)</label>
        <input
          type="number"
          min="1"
          value={radius}
          onChange={(e) => setRadius(e.target.value)}
          className={inputClass}
        />
        <p className="mt-2 text-xs text-text-2">
          Pegawai hanya bisa absen jika berada dalam radius ini dari titik
          koordinat kantor.
        </p>
      </div>
    </ModalWrapper>
    {askPassword && (
      <AdminPasswordModal
        message="Masukkan password admin untuk menyimpan radius geofencing."
        confirmLabel="Simpan"
        onCancel={() => setAskPassword(false)}
        onAuthorized={async (adminPassword) => {
          await api.put("/settings", {
            geofence_radius_meters: radius,
            adminPassword,
          });
          onSaved();
        }}
      />
    )}
    </>
  );
}

function PasswordModal({ onClose }) {
  const { alert } = useModal();
  const [form, setForm] = useState({ old: "", new: "", confirm: "" });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (form.new !== form.confirm) {
      await alert("Konfirmasi password baru tidak cocok.", {
        title: "Password Tidak Cocok",
      });
      return;
    }
    setSaving(true);
    try {
      await api.post("/auth/change-password", {
        oldPassword: form.old,
        newPassword: form.new,
      });
      await alert("Password berhasil diganti.", { title: "Berhasil" });
      onClose();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal mengganti password."), {
        title: "Gagal Mengganti Password",
        danger: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalWrapper
      title="Ganti Password"
      onClose={onClose}
      onSave={handleSave}
      saving={saving}
    >
      <div className="flex flex-col gap-3">
        <input
          type="password"
          placeholder="Password Lama"
          value={form.old}
          onChange={(e) => setForm({ ...form, old: e.target.value })}
          className={inputClass}
        />
        <input
          type="password"
          placeholder="Password Baru"
          value={form.new}
          onChange={(e) => setForm({ ...form, new: e.target.value })}
          className={inputClass}
        />
        <input
          type="password"
          placeholder="Konfirmasi Password"
          value={form.confirm}
          onChange={(e) => setForm({ ...form, confirm: e.target.value })}
          className={inputClass}
        />
      </div>
    </ModalWrapper>
  );
}

// Ganti username login untuk Admin/Pimpinan. Wajib konfirmasi password;
// sukses -> user di AuthContext & localStorage di-refresh dengan username
// baru (dipakai ulang oleh Sidebar/Topbar).
function UpdateUsernameModal({ onClose }) {
  const { alert } = useModal();
  const { user, setUser } = useAuth();
  const [form, setForm] = useState({ username: "", password: "" });
  const [saving, setSaving] = useState(false);

  const handleSave = async () => {
    if (!form.username.trim()) {
      await alert("Username baru wajib diisi.", {
        title: "Data Belum Lengkap",
      });
      return;
    }
    setSaving(true);
    try {
      const res = await api.post("/auth/change-username", {
        newUsername: form.username.trim(),
        password: form.password,
      });
      const nextUser = { ...user, username: res.data.data.username };
      localStorage.setItem("user", JSON.stringify(nextUser));
      setUser(nextUser);
      await alert("Username berhasil diganti.", { title: "Berhasil" });
      onClose();
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal mengganti username."), {
        title: "Gagal Mengganti Username",
        danger: true,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <ModalWrapper
      title="Ganti Username"
      onClose={onClose}
      onSave={handleSave}
      saving={saving}
    >
      <div className="flex flex-col gap-3">
        <input
          value={user?.username ?? ""}
          disabled
          className={inputClass}
        />
        <input
          placeholder="Username Baru"
          value={form.username}
          onChange={(e) => setForm({ ...form, username: e.target.value })}
          className={inputClass}
        />
        <input
          type="password"
          placeholder="Konfirmasi Password"
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          className={inputClass}
        />
        <p className="text-xs text-text-2">
          Username 4-50 karakter, hanya huruf, angka, titik, garis bawah, dan
          tanda hubung.
        </p>
      </div>
    </ModalWrapper>
  );
}

// Generate/regenerasi QR Code statis. Sesuai alur di laporan: Admin
// men-generate satu kali lewat halaman Pengaturan, QR Code lama otomatis
// dinonaktifkan setiap kali regenerasi dilakukan.
function GenerateQrModal({ hasExisting, onClose, onSaved }) {
  const [askPassword, setAskPassword] = useState(false);

  return (
    <>
    <ModalWrapper
      title={hasExisting ? "Regenerasi QR Code" : "Generate QR Code"}
      onClose={onClose}
      onSave={() => setAskPassword(true)}
      saving={false}
      saveLabel={hasExisting ? "Regenerasi Sekarang" : "Generate Sekarang"}
      savingLabel="Memproses..."
    >
      <p className="text-sm leading-relaxed text-text-2">
        {hasExisting
          ? "QR Code yang lama akan otomatis dinonaktifkan dan diganti dengan yang baru. Pastikan gambar QR yang tercetak di kantor segera diganti setelah ini, karena QR Code lama tidak lagi bisa dipakai untuk absen."
          : "Sistem akan membuat QR Code statis untuk titik absensi kantor. QR Code ini berlaku selamanya dan dapat dicetak untuk dipasang di kantor."}
      </p>
    </ModalWrapper>
    {askPassword && (
      <AdminPasswordModal
        message="Masukkan password admin untuk memproses QR Code absensi."
        confirmLabel={hasExisting ? "Regenerasi Sekarang" : "Generate Sekarang"}
        onCancel={() => setAskPassword(false)}
        onAuthorized={async (adminPassword) => {
          await api.post("/settings/qr-code/generate", { adminPassword });
          onSaved();
        }}
      />
    )}
    </>
  );
}

// Format tanggal ISO (yyyy-mm-dd) ke teks Indonesia, mis. "Sen, 12 Agu 2026".
function formatTanggal(iso) {
  if (!iso) return "-";
  return formatDateWithWeekdayShortID(iso);
}

// Jumlah hari kalender dalam rentang libur (inklusif, minimal 1).
function jumlahHariLibur(mulai, selesai) {
  const a = new Date(`${mulai}T00:00:00`);
  const b = new Date(`${selesai}T00:00:00`);
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime()) || b < a)
    return 1;
  return Math.round((b - a) / 86400000) + 1;
}

// Menambahkan/mengedit rentang tanggal hari libur nasional / cuti bersama.
// Mendukung rentang multi-hari (mis. libur panjang Lebaran) dengan pola
// input yang sama seperti form Izin/Cuti di app mobile: tanggal mulai +
// tanggal selesai, plus keterangan bebas untuk menjelaskan hari libur
// tersebut. Tanggal yang masuk rentang ini akan otomatis menutup akses
// scanning pegawai.
//
// [editData] diisi kalau modal dibuka untuk mengedit entri yang sudah ada
// (null berarti mode tambah baru).
function HariLiburModal({ existing, editData, editIndex, onClose, onSaved }) {
  const { alert } = useModal();
  const isEdit = !!editData;
  const [mulai, setMulai] = useState(editData?.tanggal_mulai || "");
  const [selesai, setSelesai] = useState(editData?.tanggal_selesai || "");
  const [keterangan, setKeterangan] = useState(editData?.keterangan || "");
  const [askPassword, setAskPassword] = useState(false);

  const handleSave = async () => {
    if (!mulai || !selesai) {
      await alert("Tanggal mulai dan tanggal selesai wajib diisi.", {
        title: "Data Belum Lengkap",
      });
      return;
    }
    if (selesai < mulai) {
      await alert("Tanggal selesai tidak boleh sebelum tanggal mulai.", {
        title: "Tanggal Tidak Valid",
      });
      return;
    }

    // Cegah rentang tanggal yang bertumpuk dengan entri hari libur lain.
    // Saat mode edit, entri yang sedang diedit dikecualikan lewat index-nya
    // (bukan perbandingan referensi object, karena getHolidays() membuat
    // object baru setiap render sehingga h === editData selalu false).
    const overlaps = existing.some((h, idx) => {
      if (isEdit && idx === editIndex) return false;
      return mulai <= h.tanggal_selesai && selesai >= h.tanggal_mulai;
    });
    if (overlaps) {
      await alert(
        "Rentang tanggal ini bertumpuk dengan hari libur lain yang sudah ada.",
        { title: "Tanggal Bertumpuk" },
      );
      return;
    }

    setAskPassword(true);
  };

  return (
    <>
    <ModalWrapper
      title={isEdit ? "Edit Hari Libur" : "Tambah Hari Libur Nasional"}
      onClose={onClose}
      onSave={handleSave}
      saving={false}
    >
      <div className="flex flex-col gap-3">
        <div>
          <label className={labelClass}>Tanggal Mulai</label>
          <IndonesianDatePicker
            value={mulai}
            onChange={(val) => {
              setMulai(val);
              // Jaga agar tanggal selesai tidak pernah lebih awal dari
              // tanggal mulai yang baru dipilih.
              if (!selesai || selesai < val) setSelesai(val);
            }}
          />
        </div>
        <div>
          <label className={labelClass}>Tanggal Selesai</label>
          <IndonesianDatePicker
            value={selesai}
            minISO={mulai || undefined}
            onChange={setSelesai}
          />
        </div>

        <div>
          <label className={labelClass}>Keterangan</label>
          <input
            value={keterangan}
            onChange={(e) => setKeterangan(e.target.value)}
            placeholder="Contoh: Cuti Bersama Hari Raya Idul Fitri"
            className={inputClass}
          />
        </div>

        {mulai && selesai && selesai >= mulai && (
          <div className="flex items-start gap-2.5 rounded-control border border-border bg-background px-3 py-2.5">
            <i
              className="fa-solid fa-calendar-check mt-0.5 text-primary"
              aria-hidden="true"
            ></i>
            <div>
              <div className="text-sm font-medium text-text tabular-nums">
                {mulai === selesai
                  ? formatTanggal(mulai)
                  : `${formatTanggal(mulai)} — ${formatTanggal(selesai)}`}
              </div>
              <div className="mt-0.5 text-xs text-text-2">
                {jumlahHariLibur(mulai, selesai)} hari libur · pegawai tidak
                dapat absensi pada rentang ini
              </div>
            </div>
          </div>
        )}

        <p className="text-xs text-text-2">
          Untuk hari libur satu hari, isi tanggal mulai dan tanggal selesai
          dengan tanggal yang sama.
        </p>
      </div>
    </ModalWrapper>
    {askPassword && (
      <AdminPasswordModal
        message="Masukkan password admin untuk menyimpan hari libur."
        confirmLabel="Simpan"
        onCancel={() => setAskPassword(false)}
        onAuthorized={async (adminPassword) => {
          const entry = {
            tanggal_mulai: mulai,
            tanggal_selesai: selesai,
            keterangan,
          };
          let next;
          if (isEdit) {
            next = existing.map((h, idx) => (idx === editIndex ? entry : h));
          } else {
            next = [...existing, entry];
          }
          next.sort((a, b) => a.tanggal_mulai.localeCompare(b.tanggal_mulai));
          await api.put("/settings", {
            national_holidays: next,
            adminPassword,
          });
          onSaved();
        }}
      />
    )}
    </>
  );
}

const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// Tanggal YYYY-MM-DD yang ada di kalender (mis. 2027-02-30 ditolak).
function isValidIsoDate(value) {
  if (typeof value !== "string" || !ISO_DATE_PATTERN.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

function addDaysIso(iso, days) {
  const date = new Date(`${iso}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

// Kunci pembanding nama untuk penggabungan rentang: awalan "Cuti Bersama "
// diabaikan supaya "Cuti Bersama Natal" dan "Natal" dianggap sama.
function holidayNameKey(name) {
  return String(name)
    .trim()
    .replace(/^cuti bersama\s+/i, "")
    .trim()
    .toLowerCase();
}

// Semua tanggal yang sudah tercakup data hari libur lama (rentang diurai
// per hari, termasuk data lama berbentuk string tanggal).
function expandHolidayDates(holidays) {
  const dates = new Set();
  for (const h of holidays) {
    if (!isValidIsoDate(h.tanggal_mulai)) continue;
    const akhir = isValidIsoDate(h.tanggal_selesai)
      ? h.tanggal_selesai
      : h.tanggal_mulai;
    if (akhir < h.tanggal_mulai) continue;
    for (let d = h.tanggal_mulai; d <= akhir; d = addDaysIso(d, 1)) {
      dates.add(d);
    }
  }
  return dates;
}

// Membaca JSON hari libur lalu membuat rencana import tanpa menyimpan apa pun:
// entri yang akan ditambah (sudah digabung jadi rentang), tanggal yang
// dilewati karena duplikat/nonaktif, dan item tidak valid beserta alasannya.
function analyzeHolidayJson(text, existingHolidays) {
  const result = {
    error: null,
    toAdd: [],
    duplicateDates: [],
    inactiveCount: 0,
    invalid: [],
    totalDays: 0,
  };

  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch {
    result.error =
      "Teks bukan JSON yang valid. Periksa kurung, koma, dan tanda kutip.";
    return result;
  }

  let list;
  if (Array.isArray(parsed)) {
    list = parsed;
  } else if (
    parsed &&
    typeof parsed === "object" &&
    Array.isArray(parsed.data)
  ) {
    if (parsed.success === false) {
      result.error =
        'Objek JSON berisi "success": false sehingga data tidak dapat diimport.';
      return result;
    }
    list = parsed.data;
  } else {
    result.error =
      'Format tidak dikenali. Gunakan array hari libur atau objek {"success":true,"data":[...]}.';
    return result;
  }

  if (list.length === 0) {
    result.error = "Daftar hari libur di dalam JSON kosong.";
    return result;
  }

  const existingDates = expandHolidayDates(existingHolidays);
  const seenDates = new Set();
  const validItems = [];

  list.forEach((item, index) => {
    const no = index + 1;
    if (!item || typeof item !== "object" || Array.isArray(item)) {
      result.invalid.push({
        no,
        label: "",
        reason: "Item bukan objek hari libur.",
      });
      return;
    }

    const rawName = typeof item.name === "string" ? item.name.trim() : "";

    // is_active=0 / false menandai libur nonaktif -> dilewati.
    if (
      item.is_active === 0 ||
      item.is_active === false ||
      item.is_active === "0" ||
      item.is_active === "false"
    ) {
      result.inactiveCount += 1;
      return;
    }

    if (item.date === undefined || item.date === null || item.date === "") {
      result.invalid.push({ no, label: rawName || "-", reason: "date wajib diisi." });
      return;
    }
    if (!isValidIsoDate(item.date)) {
      result.invalid.push({
        no,
        label: rawName || String(item.date),
        reason: `date "${item.date}" tidak valid (format YYYY-MM-DD).`,
      });
      return;
    }
    if (!rawName) {
      result.invalid.push({ no, label: item.date, reason: "name wajib diisi." });
      return;
    }
    if (existingDates.has(item.date) || seenDates.has(item.date)) {
      result.duplicateDates.push({ date: item.date, name: rawName });
      return;
    }

    seenDates.add(item.date);
    validItems.push({ date: item.date, name: rawName });
  });

  // Gabung rentang: hanya hari yang benar-benar bersambung (hari setelah
  // tanggal selesai entri sebelumnya) dengan nama sama setelah "Cuti Bersama "
  // dibuang. Jeda seperti akhir pekan tidak dijembatani, sehingga Jumat dan
  // Senin tetap menjadi dua entri terpisah.
  const sorted = [...validItems].sort((a, b) => a.date.localeCompare(b.date));
  for (const item of sorted) {
    const prev = result.toAdd[result.toAdd.length - 1];
    const sambung =
      prev &&
      holidayNameKey(prev.keterangan) === holidayNameKey(item.name) &&
      item.date === addDaysIso(prev.tanggal_selesai, 1);
    if (sambung) {
      prev.tanggal_selesai = item.date;
    } else {
      result.toAdd.push({
        tanggal_mulai: item.date,
        tanggal_selesai: item.date,
        keterangan: item.name,
      });
    }
  }

  result.totalDays = sorted.length;
  return result;
}

// Import daftar hari libur dari JSON (mis. hasil unduhan API hari libur
// nasional). Data yang tersimpan tetap memakai format rentang
// { tanggal_mulai, tanggal_selesai, keterangan } yang juga dibaca app mobile.
function ImportHariLiburModal({ existing, onClose, onSaved }) {
  const [text, setText] = useState("");
  const [fileName, setFileName] = useState("");
  const [fileError, setFileError] = useState("");
  const [askPassword, setAskPassword] = useState(false);

  // Baca file JSON yang dipilih lalu isi textarea (preview & simpan memakai
  // alur yang sama seperti tempel teks).
  const handlePickFile = async (e) => {
    const input = e.target;
    const file = input.files?.[0] ?? null;
    input.value = ""; // supaya file yang sama bisa dipilih ulang
    if (!file) return;
    setFileError("");
    try {
      const content = await file.text();
      setText(content);
      setFileName(file.name);
    } catch {
      setFileError(`Gagal membaca file "${file.name}".`);
    }
  };

  const analysis =
    text.trim() === "" ? null : analyzeHolidayJson(text, existing);
  const canSave = !!analysis && !analysis.error && analysis.toAdd.length > 0;

  return (
    <>
      <ModalWrapper
        title="Import Hari Libur dari JSON"
        onClose={onClose}
        onSave={() => canSave && setAskPassword(true)}
        saving={false}
        saveDisabled={!canSave}
        saveLabel={canSave ? "Simpan" : "Tidak Ada Data"}
        maxWidthClass="max-w-2xl"
      >
        <div className="flex flex-col gap-3">
          <div>
            <label className={labelClass} htmlFor="import-holiday-file">
              Import dari File
            </label>
            <div className="flex flex-wrap items-center gap-2">
              <input
                id="import-holiday-file"
                type="file"
                accept=".json,application/json"
                onChange={handlePickFile}
                className="text-xs text-text-2 file:mr-3 file:h-8 file:cursor-pointer file:rounded-control file:border file:border-border file:bg-surface file:px-2.5 file:text-xs file:font-medium file:text-text hover:file:bg-background"
              />
              {fileName && (
                <span className="min-w-0 truncate text-xs text-text-2">
                  {fileName}
                </span>
              )}
            </div>
            <p className="mt-1 text-xs text-text-2">
              Pilih file JSON untuk mengisi kolom di bawah, lalu periksa
              preview sebelum menyimpan.
            </p>
            {fileError && (
              <p className="mt-1 text-xs text-danger" role="alert">
                {fileError}
              </p>
            )}
          </div>

          <div>
            <label className={labelClass} htmlFor="import-holiday-json">
              JSON Hari Libur
            </label>
            <textarea
              id="import-holiday-json"
              value={text}
              onChange={(e) => {
                setText(e.target.value);
                setFileName("");
              }}
              rows={6}
              spellCheck={false}
              placeholder='{"success":true,"data":[{"date":"2027-01-01","name":"Tahun Baru 2027 Masehi","is_active":1}]}'
              className="w-full rounded-control border border-border bg-surface px-3 py-2 font-mono text-xs text-text placeholder:text-muted focus:border-primary"
            />
            <p className="mt-1 text-xs text-text-2">
              Tempel objek lengkap {"{"}success, data{"}"} atau array datanya
              saja. Field date (YYYY-MM-DD) dan name wajib diisi. Item dengan
              is_active bernilai 0 dilewati. Tanggal yang sudah tercakup data
              lama tidak ditambahkan lagi.
            </p>
          </div>

          {analysis?.error && (
            <div
              role="alert"
              className="flex items-start gap-2 rounded-control border border-danger/40 bg-danger/10 px-3 py-2.5 text-sm text-danger"
            >
              <i
                className="fa-solid fa-triangle-exclamation mt-0.5"
                aria-hidden="true"
              ></i>
              <span>{analysis.error}</span>
            </div>
          )}

          {analysis && !analysis.error && (
            <div className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2 text-xs">
                <StatusBadge
                  tone={analysis.toAdd.length > 0 ? "success" : "neutral"}
                  dot={false}
                >
                  Akan ditambah: {analysis.toAdd.length} entri (
                  {analysis.totalDays} hari)
                </StatusBadge>
                <StatusBadge
                  tone={
                    analysis.duplicateDates.length > 0 ? "warning" : "neutral"
                  }
                  dot={false}
                >
                  Dilewati duplikat: {analysis.duplicateDates.length}
                </StatusBadge>
                {analysis.inactiveCount > 0 && (
                  <StatusBadge tone="neutral" dot={false}>
                    Dilewati nonaktif: {analysis.inactiveCount}
                  </StatusBadge>
                )}
                <StatusBadge
                  tone={analysis.invalid.length > 0 ? "danger" : "neutral"}
                  dot={false}
                >
                  Tidak valid: {analysis.invalid.length}
                </StatusBadge>
              </div>

              {analysis.toAdd.length > 0 ? (
                <div>
                  <p className="mb-1 text-xs font-medium text-text-2">
                    Akan ditambah
                  </p>
                  <ul className="max-h-40 divide-y divide-border overflow-auto rounded-control border border-border text-sm">
                    {analysis.toAdd.map((h, idx) => (
                      <li
                        key={`${h.tanggal_mulai}-${idx}`}
                        className="flex items-center justify-between gap-3 px-3 py-1.5"
                      >
                        <span className="whitespace-nowrap text-text tabular-nums">
                          {h.tanggal_mulai === h.tanggal_selesai
                            ? formatTanggal(h.tanggal_mulai)
                            : `${formatTanggal(h.tanggal_mulai)} — ${formatTanggal(h.tanggal_selesai)}`}
                        </span>
                        <span
                          className="min-w-0 truncate text-text-2"
                          title={h.keterangan || "Hari Libur"}
                        >
                          {h.keterangan || "Hari Libur"}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-text-2">
                  Tidak ada hari libur baru untuk ditambahkan. Semua tanggal
                  valid sudah tercakup di data lama.
                </p>
              )}

              {analysis.duplicateDates.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium text-text-2">
                    Dilewati karena sudah ada
                  </p>
                  <p className="max-h-24 overflow-auto rounded-control border border-border bg-background px-3 py-2 text-xs text-text-2 tabular-nums">
                    {analysis.duplicateDates.map((d) => d.date).join(", ")}
                  </p>
                </div>
              )}

              {analysis.invalid.length > 0 && (
                <div>
                  <p className="mb-1 text-xs font-medium text-text-2">
                    Tidak valid (tidak akan disimpan)
                  </p>
                  <ul className="max-h-28 divide-y divide-border overflow-auto rounded-control border border-border text-xs">
                    {analysis.invalid.map((item, idx) => (
                      <li
                        key={idx}
                        className="flex flex-wrap gap-x-2 px-3 py-1.5"
                      >
                        <span className="font-medium text-text">
                          Item ke-{item.no}
                        </span>
                        {item.label && (
                          <span className="text-text-2">{item.label}</span>
                        )}
                        <span className="text-danger">{item.reason}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </div>
      </ModalWrapper>
      {askPassword && analysis && (
        <AdminPasswordModal
          message="Masukkan password admin untuk mengimport hari libur."
          confirmLabel="Import"
          onCancel={() => setAskPassword(false)}
          onAuthorized={async (adminPassword) => {
            const next = [...existing, ...analysis.toAdd].sort((a, b) =>
              a.tanggal_mulai.localeCompare(b.tanggal_mulai),
            );
            await api.put("/settings", {
              national_holidays: next,
              adminPassword,
            });
            onSaved();
          }}
        />
      )}
    </>
  );
}

export default function Pengaturan() {
  const { user } = useAuth();
  const { alert, confirm } = useModal();
  const isAdmin = user?.role === "admin"; // Pimpinan: hanya lihat, tidak bisa ubah konfigurasi
  const [activeModal, setActiveModal] = useState(null);
  const [settingsData, setSettingsData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [qr, setQr] = useState(null);
  const [qrLoading, setQrLoading] = useState(true);

  // Filter bulan, tahun & status untuk daftar Hari Libur Nasional, dan
  // index entri yang sedang diedit di array holidays (null = modal tambah
  // baru). Index dipakai, bukan referensi object, karena getHolidays()
  // membuat object baru setiap render.
  const [holidayFilterMonth, setHolidayFilterMonth] = useState("");
  // Default filter tahun ke tahun berjalan (kalender WIB).
  const [holidayFilterYear, setHolidayFilterYear] = useState(() =>
    todayWibISO().slice(0, 4),
  );
  const [holidayFilterStatus, setHolidayFilterStatus] = useState("semua");
  const [editingHolidayIndex, setEditingHolidayIndex] = useState(null);
  const [holidayToDelete, setHolidayToDelete] = useState(null);

  const loadSettings = async () => {
    setLoading(true);
    try {
      const res = await api.get("/settings");
      setSettingsData(res.data.data);
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal memuat info sistem."), {
        title: "Gagal Memuat Data",
        danger: true,
      });
    } finally {
      setLoading(false);
    }
  };

  const loadQr = async () => {
    setQrLoading(true);
    try {
      const res = await api.get("/settings/qr-code");
      setQr(res.data.data);
    } catch {
      // Belum pernah generate -> backend membalas 404, itu kondisi normal di sini.
      setQr(null);
    } finally {
      setQrLoading(false);
    }
  };

  useEffect(() => {
    // Microtask: setLoading/setQrLoading di dalam loader tidak boleh jalan
    // sinkron di badan effect (rule react-hooks/set-state-in-effect).
    Promise.resolve().then(() => {
      loadSettings();
      loadQr();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Menormalisasi data hari libur ke bentuk rentang tanggal + keterangan.
  // Mendukung format lama (array tanggal string tunggal, mis.
  // ["2026-08-17"]) sekaligus format baru (array objek
  // { tanggal_mulai, tanggal_selesai, keterangan }) supaya data lama yang
  // sudah tersimpan tetap tampil dengan benar.
  const getHolidays = () => {
    const raw = settingsData?.settings?.national_holidays;
    let list;
    try {
      list = typeof raw === "string" ? JSON.parse(raw) : raw || [];
    } catch {
      list = [];
    }
    return list.map((item) =>
      typeof item === "string"
        ? { tanggal_mulai: item, tanggal_selesai: item, keterangan: "" }
        : {
            tanggal_mulai: item.tanggal_mulai ?? item.start ?? "",
            tanggal_selesai:
              item.tanggal_selesai ??
              item.end ??
              item.tanggal_mulai ??
              item.start ??
              "",
            keterangan: item.keterangan ?? "",
          },
    );
  };

  const holidays = getHolidays();

  const close = () => {
    setActiveModal(null);
    setEditingHolidayIndex(null);
  };
  const saved = () => {
    close();
    loadSettings();
    loadQr();
  };

  const openHolidayModal = (holiday = null) => {
    // Simpan index di array holidays, bukan object-nya. Object dari
    // getHolidays() dibuat ulang tiap render sehingga referensi tidak stabil.
    setEditingHolidayIndex(holiday ? holidays.indexOf(holiday) : null);
    setActiveModal("hari-libur");
  };

  const handleDeleteHoliday = async (holiday) => {
    const label =
      holiday.tanggal_mulai === holiday.tanggal_selesai
        ? holiday.tanggal_mulai
        : `${holiday.tanggal_mulai} s/d ${holiday.tanggal_selesai}`;
    const confirmed = await confirm(`Hapus hari libur ${label}?`, {
      title: "Hapus Hari Libur",
      confirmLabel: "Hapus",
      danger: true,
    });
    if (!confirmed) return;
    setHolidayToDelete(holiday);
  };

  const handlePrintQr = () => {
    if (!qr?.image_path) return;
    const url = `${FILE_BASE_URL}${qr.image_path}`;
    const win = window.open("", "_blank", "width=480,height=640");
    if (!win) return;
    win.document.write(`
      <html>
        <head><title>Cetak QR Code Absensi</title></head>
        <body style="text-align:center;font-family:sans-serif;padding:40px;">
          <h2 style="margin-bottom:4px;">QR Code Absensi</h2>
          <p style="margin-top:0;color:#555;">BUMDESMA Podo Rukun LKD</p>
          <img src="${url}" style="width:320px;height:320px;margin-top:20px;" />
        </body>
      </html>
    `);
    win.document.close();
    win.onload = () => {
      win.focus();
      win.print();
    };
  };

  const jadwalReguler = settingsData?.workSchedules?.find(
    (ws) => ws.day_type === "reguler",
  );
  const jadwalSabtu = settingsData?.workSchedules?.find(
    (ws) => ws.day_type === "sabtu",
  );
  const settings = settingsData?.settings || {};
  const lat = settings.office_latitude;
  const lng = settings.office_longitude;
  const hasCoords =
    lat !== undefined &&
    lat !== null &&
    lat !== "" &&
    lng !== undefined &&
    lng !== null &&
    lng !== "";
  const mapsSrc = hasCoords
    ? `https://www.google.com/maps?q=${lat},${lng}&z=17&output=embed`
    : null;

  const allCards = [
    {
      id: "lokasi",
      icon: "fa-location-dot",
      label: "Lokasi Kantor",
      adminOnly: true,
    },
    {
      id: "radius",
      icon: "fa-satellite-dish",
      label: "Radius Geofencing",
      adminOnly: true,
    },
    {
      id: "qr",
      icon: "fa-qrcode",
      label: qr ? "Regenerasi QR Code" : "Generate QR Code",
      adminOnly: true,
    },
    {
      id: "password",
      icon: "fa-lock",
      label: "Ganti Password",
      adminOnly: false,
    },
    {
      id: "username",
      icon: "fa-user-pen",
      label: "Ganti Username",
      adminOnly: false,
    },
  ];
  const cards = allCards.filter((c) => isAdmin || !c.adminOnly);

  const today = todayWibISO();
  const currentYear = today.slice(0, 4);

  // Tahun-tahun yang tersedia untuk dropdown filter, diambil dari tanggal
  // mulai/selesai seluruh entri libur ditambah tahun berjalan (selalu terurut
  // menaik, unik). Tahun berjalan ikut supaya opsi default selalu ada.
  const holidayYears = Array.from(
    new Set([
      currentYear,
      ...holidays.flatMap((h) =>
        [h.tanggal_mulai?.slice(0, 4), h.tanggal_selesai?.slice(0, 4)].filter(
          Boolean,
        ),
      ),
    ]),
  ).sort();

  // Daftar hari libur yang sudah difilter berdasarkan bulan/tahun terpilih
  // (kalau ada) dan status (semua / akan datang / selesai), diurutkan
  // berdasarkan tanggal mulai. Entri berlangsung dihitung masuk "akan datang".
  const filteredHolidays = holidays
    .filter((h) => {
      // Filter tahun: rentang libur menyentuh tahun terpilih.
      if (holidayFilterYear) {
        const yearStart = `${holidayFilterYear}-01-01`;
        const yearEnd = `${holidayFilterYear}-12-31`;
        if (h.tanggal_selesai < yearStart || h.tanggal_mulai > yearEnd)
          return false;
      }
      // Filter bulan: rentang libur menyentuh bulan terpilih.
      if (!holidayFilterMonth) return true;
      const [fy, fm] = holidayFilterMonth.split("-");
      const monthStart = `${fy}-${fm}-01`;
      const monthEnd = `${fy}-${fm}-31`;
      return h.tanggal_mulai <= monthEnd && h.tanggal_selesai >= monthStart;
    })
    .filter((h) => {
      if (holidayFilterStatus === "semua") return true;
      const selesai = h.tanggal_selesai >= today;
      if (holidayFilterStatus === "akan-datang") return selesai;
      return !selesai; // "selesai"
    })
    .sort((a, b) => a.tanggal_mulai.localeCompare(b.tanggal_mulai));

  const holidayFilterActive =
    holidayFilterMonth ||
    holidayFilterYear !== currentYear ||
    holidayFilterStatus !== "semua";

  const renderJadwalAction = (ws) =>
    isAdmin ? (
      <Button
        variant="row"
        size="xs"
        onClick={() => setActiveModal(`jadwal-${ws.day_type}`)}
      >
        <i className="fa-solid fa-pen text-[11px]" aria-hidden="true"></i>
        Edit
      </Button>
    ) : null;

  const workColumns = [
    {
      key: "label",
      header: "Jadwal",
      mobile: "primary",
      render: (ws) => (
        <span className="font-medium text-text">{ws.label}</span>
      ),
    },
    {
      key: "masuk",
      header: "Masuk",
      className: "whitespace-nowrap text-text-2 tabular-nums",
      render: (ws) => ws.start_time?.slice(0, 5),
    },
    {
      key: "pulang",
      header: "Pulang",
      className: "whitespace-nowrap text-text-2 tabular-nums",
      render: (ws) => ws.end_time?.slice(0, 5),
    },
    {
      key: "toleransi",
      header: "Toleransi",
      className: "whitespace-nowrap text-text-2 tabular-nums",
      render: (ws) => `${ws.late_tolerance_minutes} menit`,
    },
    {
      key: "status",
      header: "Status",
      mobile: "hidden",
      className: "whitespace-nowrap",
      render: (ws) => (
        <StatusBadge tone={ws.is_active ? "success" : "neutral"}>
          {ws.is_active ? "Aktif" : "Nonaktif"}
        </StatusBadge>
      ),
    },
    ...(isAdmin
      ? [
          {
            key: "aksi",
            header: "",
            mobile: "hidden",
            className: "whitespace-nowrap text-right",
            render: renderJadwalAction,
          },
        ]
      : []),
  ];

  const renderWorkMobileRow = (ws) => (
    <div className="flex flex-col gap-2">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-text">{ws.label}</div>
          <div className="mt-0.5 text-xs text-text-2 tabular-nums">
            {ws.start_time?.slice(0, 5)} - {ws.end_time?.slice(0, 5)} ·
            Toleransi {ws.late_tolerance_minutes} menit
          </div>
        </div>
        <StatusBadge tone={ws.is_active ? "success" : "neutral"}>
          {ws.is_active ? "Aktif" : "Nonaktif"}
        </StatusBadge>
      </div>
      {isAdmin && (
        <div className="flex justify-end">{renderJadwalAction(ws)}</div>
      )}
    </div>
  );

  return (
    <div className="flex-1 flex flex-col bg-background min-h-screen min-w-0">
      <Topbar title="Pengaturan" />
      <div className="p-4 md:p-6 flex flex-col gap-4 md:gap-5 min-w-0">
        {loading ? (
          <Panel>
            <p className="py-2 text-center text-sm text-text-2">
              <i
                className="fa-solid fa-spinner fa-spin mr-2"
                aria-hidden="true"
              ></i>
              Memuat info sistem...
            </p>
          </Panel>
        ) : (
          <div className="flex flex-col gap-4 min-w-0">
            <h2 className="text-base font-semibold text-text">Info Sistem</h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Panel title="Radius Geofencing">
                <div className="text-display font-semibold text-text tabular-nums">
                  {settings.geofence_radius_meters ?? "-"}{" "}
                  <span className="text-sm font-normal text-text-2">
                    meter
                  </span>
                </div>
                <p className="mt-2 text-xs text-text-2">
                  Pegawai hanya bisa melakukan absensi jika berada dalam radius
                  ini dari titik kantor.
                </p>
              </Panel>

              <Panel title="Koordinat Kantor">
                <div className="flex flex-col gap-1 text-sm text-text tabular-nums">
                  <div>
                    <span className="text-text-2">Latitude:</span> {lat ?? "-"}
                  </div>
                  <div>
                    <span className="text-text-2">Longitude:</span>{" "}
                    {lng ?? "-"}
                  </div>
                </div>
              </Panel>
            </div>

            <Panel title="Lokasi Kantor">
              {mapsSrc ? (
                <div className="overflow-hidden rounded-control border border-border">
                  <iframe
                    title="Lokasi Kantor"
                    src={mapsSrc}
                    width="100%"
                    height="280"
                    style={{ border: 0 }}
                    loading="lazy"
                    referrerPolicy="no-referrer-when-downgrade"
                  ></iframe>
                </div>
              ) : (
                <p className="text-sm text-text-2">
                  Koordinat kantor belum diatur.
                </p>
              )}
            </Panel>

            {/* Jam Kerja - setiap baris punya tombol edit sendiri-sendiri */}
            <Panel title="Jam Kerja" bodyClassName="">
              {!settingsData?.workSchedules?.length ? (
                <p className="px-4 py-4 text-sm text-text-2 sm:px-5">
                  Belum ada jadwal kerja.
                </p>
              ) : (
                <Table
                  columns={workColumns}
                  rows={settingsData.workSchedules}
                  rowKey={(ws) => ws.id}
                  renderMobileRow={renderWorkMobileRow}
                  cardBreakpoint="md"
                />
              )}
            </Panel>

            {/* QR Code Absensi */}
            <Panel
              title="QR Code Absensi"
              actions={
                isAdmin && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setActiveModal("qr")}
                  >
                    {qr ? "Regenerasi QR Code" : "Generate QR Code"}
                  </Button>
                )
              }
            >
              {qrLoading ? (
                <p className="text-sm text-text-2">
                  <i
                    className="fa-solid fa-spinner fa-spin mr-2"
                    aria-hidden="true"
                  ></i>
                  Memuat QR Code...
                </p>
              ) : qr ? (
                <div className="flex flex-col items-center gap-3 py-2">
                  <div className="rounded-control border border-border bg-surface p-3">
                    <img
                      src={`${FILE_BASE_URL}${qr.image_path}`}
                      alt="QR Code Absensi"
                      className="h-56 w-56 object-contain"
                    />
                  </div>
                  <p className="text-xs text-text-2 tabular-nums">
                    Dibuat {formatWibDateTime(qr.generated_at) || "-"}
                  </p>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handlePrintQr}
                  >
                    <i className="fa-solid fa-print" aria-hidden="true"></i>
                    Cetak QR Code
                  </Button>
                </div>
              ) : (
                <p className="text-sm text-text-2">
                  Belum ada QR Code yang di-generate. Klik "Generate QR Code"
                  untuk membuatnya, lalu cetak dan pasang di kantor.
                </p>
              )}
            </Panel>

            {/* Hari Libur Nasional */}
            <Panel
              title={
                <span className="flex flex-wrap items-center gap-2">
                  Hari Libur Nasional
                  {filteredHolidays.length > 0 && (
                    <StatusBadge tone="neutral" dot={false}>
                      {filteredHolidays.length}
                    </StatusBadge>
                  )}
                </span>
              }
              actions={
                isAdmin && (
                  <div className="flex flex-wrap items-center gap-2">
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => setActiveModal("import-hari-libur")}
                    >
                      <i
                        className="fa-solid fa-file-import"
                        aria-hidden="true"
                      ></i>
                      Import JSON
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      onClick={() => openHolidayModal(null)}
                    >
                      <i className="fa-solid fa-plus" aria-hidden="true"></i>
                      Tambah Hari Libur
                    </Button>
                  </div>
                )
              }
              bodyClassName="p-4 sm:p-5 flex flex-col gap-4"
            >
              {/* Filter bulan & status */}
              <div className="flex flex-wrap items-end gap-2">
                <div className="flex flex-col">
                  <label className={labelClass}>Filter Bulan:</label>
                  <div className="w-44">
                    <IndonesianMonthPicker
                      value={holidayFilterMonth}
                      onChange={setHolidayFilterMonth}
                    />
                  </div>
                </div>
                <div className="flex flex-col">
                  <label className={labelClass}>Filter Tahun:</label>
                  <select
                    value={holidayFilterYear}
                    onChange={(e) => setHolidayFilterYear(e.target.value)}
                    className="h-9 rounded-control border border-border bg-surface px-3 text-sm text-text"
                  >
                    <option value="">Semua Tahun</option>
                    {holidayYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex flex-col">
                  <label className={labelClass}>Status:</label>
                  <select
                    value={holidayFilterStatus}
                    onChange={(e) => setHolidayFilterStatus(e.target.value)}
                    className="h-9 rounded-control border border-border bg-surface px-3 text-sm text-text"
                  >
                    <option value="semua">Semua</option>
                    <option value="akan-datang">Akan Datang</option>
                    <option value="selesai">Selesai</option>
                  </select>
                </div>
                {holidayFilterActive && (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => {
                      setHolidayFilterMonth("");
                      setHolidayFilterYear(currentYear);
                      setHolidayFilterStatus("semua");
                    }}
                  >
                    Reset
                  </Button>
                )}
              </div>

              {filteredHolidays.length === 0 ? (
                <div className="py-6 text-center">
                  <i
                    className="fa-solid fa-umbrella-beach text-2xl text-muted/60 mb-2"
                    aria-hidden="true"
                  ></i>
                  <p className="text-sm text-text-2">
                    {holidayFilterActive
                      ? "Tidak ada hari libur yang cocok dengan filter."
                      : "Belum ada hari libur yang ditetapkan."}
                  </p>
                  <p className="mt-1 text-xs text-text-2">
                    {holidayFilterActive
                      ? "Coba ubah bulan/tahun/status atau reset filter."
                      : isAdmin
                        ? 'Klik "Tambah Hari Libur" untuk menetapkan tanggal libur.'
                        : "Hari libur akan tampil di sini setelah ditetapkan admin."}
                  </p>
                </div>
              ) : (
                <div className="max-h-[420px] overflow-auto rounded-control border border-border">
                  <table className="w-full min-w-[600px] text-left text-sm">
                    <thead className="sticky top-0 z-10 bg-surface">
                      <tr className="border-b border-border">
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-xs font-medium text-text-2"
                        >
                          Tanggal
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-xs font-medium text-text-2"
                        >
                          Nama
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-xs font-medium text-text-2"
                        >
                          Status
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-xs font-medium text-text-2"
                        >
                          Durasi
                        </th>
                        <th
                          scope="col"
                          className="whitespace-nowrap px-3 py-2 text-right text-xs font-medium text-text-2"
                        >
                          Aksi
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {filteredHolidays.map((h, i) => {
                        const isSingleDay =
                          h.tanggal_mulai === h.tanggal_selesai;
                        // Hari libur yang tanggal selesainya sudah lewat tidak
                        // lagi bisa diedit/dihapus - hanya ditampilkan sebagai
                        // riwayat.
                        const isUpcoming = h.tanggal_selesai >= today;
                        const isOngoing =
                          isUpcoming && h.tanggal_mulai <= today;

                        // Status tampil: berlangsung (hari ini libur), akan
                        // datang, atau sudah selesai (riwayat).
                        const statusLabel = isOngoing
                          ? "Berlangsung"
                          : isUpcoming
                            ? "Akan Datang"
                            : "Selesai";

                        const rentangTeks = isSingleDay
                          ? formatTanggal(h.tanggal_mulai)
                          : `${formatTanggal(h.tanggal_mulai)} — ${formatTanggal(h.tanggal_selesai)}`;

                        return (
                          <tr
                            key={`${h.tanggal_mulai}-${h.tanggal_selesai}-${i}`}
                            className={`h-12 hover:bg-background ${
                              isUpcoming ? "" : "opacity-70"
                            }`}
                          >
                            <td className="h-12 whitespace-nowrap px-3 align-middle text-text tabular-nums">
                              {rentangTeks}
                            </td>
                            <td className="h-12 px-3 align-middle">
                              <span
                                className="block max-w-[260px] truncate font-medium text-text"
                                title={h.keterangan || "Hari Libur"}
                              >
                                {h.keterangan || "Hari Libur"}
                              </span>
                            </td>
                            <td className="h-12 whitespace-nowrap px-3 align-middle">
                              <StatusBadge
                                tone={
                                  isOngoing
                                    ? "success"
                                    : isUpcoming
                                      ? "info"
                                      : "neutral"
                                }
                              >
                                {statusLabel}
                              </StatusBadge>
                            </td>
                            <td className="h-12 whitespace-nowrap px-3 align-middle text-text-2 tabular-nums">
                              {jumlahHariLibur(
                                h.tanggal_mulai,
                                h.tanggal_selesai,
                              )}{" "}
                              hari
                            </td>
                            <td className="h-12 whitespace-nowrap px-3 align-middle text-right">
                              {isAdmin && isUpcoming && (
                                <div className="flex items-center justify-end gap-1">
                                  <Button
                                    variant="row"
                                    size="xs"
                                    onClick={() => openHolidayModal(h)}
                                  >
                                    <i
                                      className="fa-solid fa-pen text-[11px]"
                                      aria-hidden="true"
                                    ></i>
                                    Edit
                                  </Button>
                                  <Button
                                    variant="rowDanger"
                                    size="xs"
                                    onClick={() => handleDeleteHoliday(h)}
                                  >
                                    Hapus
                                  </Button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              <p className="text-xs text-text-2">
                Pegawai tidak dapat melakukan absensi pada tanggal yang termasuk
                dalam rentang hari libur.
              </p>
            </Panel>
          </div>
        )}

        {/* Backup data sistem (admin saja) */}
        <BackupCard />

        {/* Log aktivitas sistem (admin saja, expand/collapse) */}
        <AktivitasLogCard />

        <Panel title="Ubah Pengaturan">
          <div className="flex flex-wrap gap-2">
            {cards.map((c) => (
              <Button
                key={c.id}
                variant="secondary"
                onClick={() => setActiveModal(c.id)}
              >
                <i className={`fa-solid ${c.icon}`} aria-hidden="true"></i>
                {c.label}
              </Button>
            ))}
          </div>
        </Panel>
      </div>

      {activeModal === "lokasi" && (
        <LokasiModal settings={settings} onClose={close} onSaved={saved} />
      )}
      {activeModal === "radius" && (
        <RadiusModal settings={settings} onClose={close} onSaved={saved} />
      )}
      {activeModal === "password" && <PasswordModal onClose={close} />}
      {activeModal === "username" && (
        <UpdateUsernameModal onClose={close} />
      )}
      {activeModal === "qr" && (
        <GenerateQrModal hasExisting={!!qr} onClose={close} onSaved={saved} />
      )}
      {activeModal === "hari-libur" && (
        <HariLiburModal
          existing={holidays}
          editData={
            editingHolidayIndex !== null
              ? holidays[editingHolidayIndex]
              : null
          }
          editIndex={editingHolidayIndex}
          onClose={close}
          onSaved={saved}
        />
      )}
      {activeModal === "import-hari-libur" && (
        <ImportHariLiburModal
          existing={holidays}
          onClose={close}
          onSaved={saved}
        />
      )}
      {activeModal === "jadwal-reguler" && jadwalReguler && (
        <JadwalKerjaModal
          schedule={jadwalReguler}
          dayLabel="Senin - Jumat"
          onClose={close}
          onSaved={saved}
        />
      )}
      {activeModal === "jadwal-sabtu" && jadwalSabtu && (
        <JadwalKerjaModal
          schedule={jadwalSabtu}
          dayLabel="Sabtu (Piket)"
          onClose={close}
          onSaved={saved}
        />
      )}
      {holidayToDelete && (
        <AdminPasswordModal
          message="Masukkan password admin untuk menghapus hari libur."
          confirmLabel="Hapus"
          onCancel={() => setHolidayToDelete(null)}
          onAuthorized={async (adminPassword) => {
            const idx = holidays.indexOf(holidayToDelete);
            const next = holidays.filter((_, i) => i !== idx);
            await api.put("/settings", {
              national_holidays: next,
              adminPassword,
            });
            setHolidayToDelete(null);
            await loadSettings();
          }}
        />
      )}
    </div>
  );
}
