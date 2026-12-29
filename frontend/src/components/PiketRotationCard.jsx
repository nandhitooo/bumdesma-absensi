import { useEffect, useState } from "react";
import api, { getErrorMessage } from "../lib/api";
import { useModal } from "../context/useModal";
import AdminPasswordModal from "./AdminPasswordModal";
import SaturdayPicker from "./SaturdayPicker";
import Button from "./Button";
import StatusBadge from "./StatusBadge";

// Sabtu terdekat (hari ini kalau kebetulan Sabtu). Dipakai sebagai tampilan
// default ketika siklus giliran belum punya tanggal mulai tersimpan.
// Backend memakai default yang sama (utils/piketRotation.js:
// firstSaturdayOnOrAfter(today)), jadi nilai yang ditampilkan akurat — sekaligus
// mencegah SaturdayPicker menerima undefined (akan menjadi "Invalid Date").
function defaultSaturday() {
  const d = new Date();
  const diff = (6 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

// Card "Giliran Piket (Otomatis)".
//
// Admin mengatur daftar pegawai berurut + berapa orang per Sabtu + berapa pekan
// ke depan. Backend (utils/piketRotation.js) memutar daftar itu secara melingkar
// tiap Sabtu dan menyimpan jadwalnya otomatis, lalu mengirim notifikasi.
//
// `canEdit` = false untuk Pimpinan: hanya melihat konfigurasi & pratinjau.
export default function PiketRotationCard({ canEdit = false }) {
  const { alert, confirm } = useModal();

  const [state, setState] = useState(null);
  const [pegawaiList, setPegawaiList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savingMembers, setSavingMembers] = useState(false);
  const [generating, setGenerating] = useState(false);
  // Aksi yang menunggu konfirmasi password admin: "config" | "members" | "generate".
  const [passwordAction, setPasswordAction] = useState(null);

  const [form, setForm] = useState({ enabled: false, start: "", perSabtu: 1, weeksAhead: 4 });
  const [draftMembers, setDraftMembers] = useState([]);
  const [pickUser, setPickUser] = useState("");

  const applyState = (data) => {
    setState(data);
    setForm({
      enabled: !!data.enabled,
      start: data.start || defaultSaturday(),
      perSabtu: data.perSabtu ?? 1,
      weeksAhead: data.weeksAhead ?? 4,
    });
    setDraftMembers(
      (data.members || []).map((m) => ({
        id: m.user_id,
        name: m.user?.name ?? m.name ?? m.user_id,
        nip: m.user?.nip ?? m.nip ?? null,
      })),
    );
  };

  const loadData = async () => {
    setLoading(true);
    try {
      const [rotationRes, pegawaiRes] = await Promise.all([
        api.get("/piket/rotation"),
        canEdit
          ? api.get("/users", { params: { role: "pegawai", limit: 100 } })
          : null,
      ]);
      applyState(rotationRes.data.data);
      if (pegawaiRes) setPegawaiList(pegawaiRes.data.data);
    } catch (err) {
      await alert(getErrorMessage(err, "Gagal memuat pengaturan giliran piket."), {
        title: "Gagal Memuat Data",
        danger: true,
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Microtask: setState tidak boleh jalan sinkron di badan effect
    // (rule react-hooks/set-state-in-effect, sama seperti Piket.jsx).
    Promise.resolve().then(loadData);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // --- Daftar anggota giliran (urutan array = urutan giliran) ---
  const addMember = () => {
    if (!pickUser) return;
    if (draftMembers.some((m) => m.id === pickUser)) {
      setPickUser("");
      return;
    }
    const p = pegawaiList.find((u) => u.id === pickUser);
    if (!p) return;
    setDraftMembers([...draftMembers, { id: p.id, name: p.name, nip: p.nip ?? null }]);
    setPickUser("");
  };

  const moveMember = (index, delta) => {
    const next = [...draftMembers];
    const target = index + delta;
    if (target < 0 || target >= next.length) return;
    [next[index], next[target]] = [next[target], next[index]];
    setDraftMembers(next);
  };

  const removeMember = (id) => setDraftMembers(draftMembers.filter((m) => m.id !== id));

  const handleSaveConfig = () => {
    if (savingConfig) return;
    setPasswordAction("config");
  };

  const handleSaveMembers = () => {
    if (savingMembers) return;
    setPasswordAction("members");
  };

  const handleGenerate = async () => {
    if (generating) return;
    const confirmed = await confirm(
      `Buat jadwal giliran piket untuk ${form.weeksAhead} pekan ke depan?\n\n` +
        "Jadwal yang sudah ada (termasuk assign manual) tidak akan tertimpa, " +
        "dan notifikasi otomatis dikirim ke pegawai yang baru terjadwal.",
      { title: "Generate Jadwal Giliran", confirmLabel: "Generate" },
    );
    if (!confirmed) return;
    setPasswordAction("generate");
  };

  // Dijalankan AdminPasswordModal setelah password admin diisi. Error
  // dilempar ke modal supaya pesannya tampil di dalam modal.
  const handleAuthorized = async (adminPassword) => {
    if (passwordAction === "config") {
      setSavingConfig(true);
      try {
        await api.put("/piket/rotation", {
          enabled: form.enabled,
          start: form.start || "",
          perSabtu: Number(form.perSabtu),
          weeksAhead: Number(form.weeksAhead),
          adminPassword,
        });
        await loadData();
        setPasswordAction(null);
        await alert("Pengaturan giliran piket disimpan.", { title: "Berhasil" });
      } finally {
        setSavingConfig(false);
      }
      return;
    }
    if (passwordAction === "members") {
      setSavingMembers(true);
      try {
        await api.put("/piket/rotation/members", {
          userIds: draftMembers.map((m) => m.id),
          adminPassword,
        });
        await loadData();
        setPasswordAction(null);
        await alert(`${draftMembers.length} pegawai tersimpan di daftar giliran.`, {
          title: "Berhasil",
        });
      } finally {
        setSavingMembers(false);
      }
      return;
    }
    if (passwordAction === "generate") {
      setGenerating(true);
      try {
        const res = await api.post("/piket/rotation/generate", { adminPassword });
        await loadData();
        setPasswordAction(null);
        await alert(res.data.message || "Jadwal giliran dibuat.", {
          title: "Berhasil",
        });
      } finally {
        setGenerating(false);
      }
    }
  };

  if (loading) {
    return (
      <div className="bg-surface border border-border rounded-panel p-5 text-center text-sm text-text-2">
        Memuat pengaturan giliran...
      </div>
    );
  }

  const plan = state?.plan || [];
  const perSabtu = Math.max(1, Number(form.perSabtu) || 1);
  const fieldClass =
    "w-full h-9 px-3 bg-surface border border-border rounded-control text-sm text-text outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:bg-background disabled:text-muted";
  const iconButtonClass =
    "w-7 h-7 rounded-control border border-border bg-surface text-text-2 hover:text-text hover:bg-background disabled:opacity-40 disabled:cursor-not-allowed focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary";

  return (
    <div className="bg-surface border border-border rounded-panel p-4 sm:p-5">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <div className="flex items-center gap-2 flex-wrap">
          <i
            className="fa-solid fa-arrows-rotate text-primary"
            aria-hidden="true"
          ></i>
          <h2 className="text-base font-semibold text-text">
            Giliran Piket (Otomatis)
          </h2>
          <StatusBadge tone={state?.enabled ? "success" : "neutral"}>
            {state?.enabled ? "Aktif" : "Nonaktif"}
          </StatusBadge>
        </div>
        {canEdit && (
          <Button
            variant="secondary"
            size="sm"
            onClick={handleGenerate}
            disabled={generating}
          >
            <i
              className="fa-solid fa-wand-magic-sparkles"
              aria-hidden="true"
            ></i>
            {generating ? "Membuat..." : "Generate Sekarang"}
          </Button>
        )}
      </div>

      <p className="mt-1.5 mb-4 text-sm text-text-2">
        Pegawai pada daftar ini bergiliran otomatis tiap Sabtu sesuai urutan.
        Kalau aktif, server mengisi jadwal beberapa pekan ke depan sendiri dan
        mengirim notifikasi ke pegawai yang baru terjadwal.
      </p>

      {/* Pengaturan */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-4">
        <div>
          <div className="text-xs font-medium text-text-2 mb-1">
            Pegawai per Sabtu
          </div>
          <input
            type="number"
            min="1"
            max="20"
            value={form.perSabtu}
            disabled={!canEdit}
            onChange={(e) => setForm({ ...form, perSabtu: e.target.value })}
            className={fieldClass}
          />
        </div>
        <div>
          <div className="text-xs font-medium text-text-2 mb-1">
            Buat berapa pekan ke depan
          </div>
          <input
            type="number"
            min="1"
            max="52"
            value={form.weeksAhead}
            disabled={!canEdit}
            onChange={(e) => setForm({ ...form, weeksAhead: e.target.value })}
            className={fieldClass}
          />
        </div>
        <div>
          <div className="text-xs font-medium text-text-2 mb-1">
            Sabtu mulai siklus
          </div>
          {canEdit ? (
            <SaturdayPicker
              value={form.start}
              onChange={(v) => setForm({ ...form, start: v })}
            />
          ) : (
            <div className="flex items-center h-9 text-sm text-text">
              {form.start || "-"}
            </div>
          )}
          {!state?.start && (
            <div className="text-xs text-muted mt-1">
              Default: Sabtu terdekat
            </div>
          )}
        </div>
      </div>

      {canEdit && (
        <div className="flex flex-wrap items-center gap-3 mb-4">
          <label className="flex items-center gap-2 text-sm text-text cursor-pointer">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm({ ...form, enabled: e.target.checked })}
              className="w-4 h-4 accent-primary"
            />
            Aktifkan giliran otomatis
          </label>
          <Button
            variant="secondary"
            size="sm"
            onClick={handleSaveConfig}
            disabled={savingConfig}
          >
            {savingConfig ? "Menyimpan..." : "Simpan Pengaturan"}
          </Button>
        </div>
      )}

      {/* Daftar anggota giliran */}
      <div className="border-t border-border pt-4">
        <div className="mb-2 text-sm text-text-2">
          <span className="font-medium text-text">
            Daftar Giliran ({draftMembers.length} pegawai)
          </span>
          {draftMembers.length > 0 && (
            <span>
              {" "}
              — tiap Sabtu diambil {Math.min(perSabtu, draftMembers.length)}{" "}
              orang berurutan
            </span>
          )}
        </div>

        {draftMembers.length === 0 ? (
          <p className="text-xs text-text-2 bg-background border border-border rounded-control px-3 py-3">
            Belum ada pegawai di daftar giliran.
          </p>
        ) : (
          <ol className="flex flex-col gap-1.5">
            {draftMembers.map((m, i) => (
              <li
                key={m.id}
                className="flex items-center gap-3 bg-background border border-border rounded-control px-3 py-2"
              >
                <span className="w-5 shrink-0 text-center text-xs font-medium text-text-2 tabular-nums">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-text truncate">
                    {m.name}
                  </div>
                  {m.nip && (
                    <div className="text-xs text-text-2 tabular-nums">
                      {m.nip}
                    </div>
                  )}
                </div>
                {canEdit && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveMember(i, -1)}
                      disabled={i === 0}
                      title="Naikkan urutan"
                      aria-label="Naikkan urutan"
                      className={iconButtonClass}
                    >
                      <i
                        className="fa-solid fa-arrow-up text-[11px]"
                        aria-hidden="true"
                      ></i>
                    </button>
                    <button
                      type="button"
                      onClick={() => moveMember(i, 1)}
                      disabled={i === draftMembers.length - 1}
                      title="Turunkan urutan"
                      aria-label="Turunkan urutan"
                      className={iconButtonClass}
                    >
                      <i
                        className="fa-solid fa-arrow-down text-[11px]"
                        aria-hidden="true"
                      ></i>
                    </button>
                    <button
                      type="button"
                      onClick={() => removeMember(m.id)}
                      title="Keluarkan dari giliran"
                      aria-label="Keluarkan dari giliran"
                      className="w-7 h-7 rounded-control border border-border bg-surface text-danger hover:bg-danger/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <i
                        className="fa-solid fa-xmark text-[11px]"
                        aria-hidden="true"
                      ></i>
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ol>
        )}

        {canEdit && (
          <div className="flex gap-2 mt-3">
            <select
              value={pickUser}
              onChange={(e) => setPickUser(e.target.value)}
              className={`${fieldClass} flex-1 min-w-0`}
            >
              <option value="">Tambah pegawai ke giliran...</option>
              {pegawaiList
                .filter((u) => !draftMembers.some((m) => m.id === u.id))
                .map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
            </select>
            <Button
              variant="secondary"
              onClick={addMember}
              disabled={!pickUser}
              aria-label="Tambah pegawai ke giliran"
              className="shrink-0"
            >
              <i className="fa-solid fa-plus" aria-hidden="true"></i>
            </Button>
            <Button
              variant="secondary"
              onClick={handleSaveMembers}
              disabled={savingMembers}
              className="shrink-0"
            >
              {savingMembers ? "Menyimpan..." : "Simpan Daftar"}
            </Button>
          </div>
        )}
      </div>

      {/* Pratinjau giliran */}
      <div className="border-t border-border mt-4 pt-4">
        <div className="mb-2 text-sm text-text-2">
          <span className="font-medium text-text">
            Pratinjau Giliran ({plan.length} Sabtu)
          </span>
        </div>
        {plan.length === 0 ? (
          <p className="text-xs text-text-2">Belum ada pratinjau.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            {plan.map((p) => (
              <div
                key={p.tanggal}
                className="flex items-center justify-between gap-3 bg-background border border-border rounded-control px-3 py-2"
              >
                <span className="text-xs font-medium text-text-2 tabular-nums shrink-0">
                  {p.tanggal}
                </span>
                <span className="text-xs text-text text-right truncate">
                  {p.members.length > 0
                    ? p.members.map((m) => m.name).join(", ")
                    : "—"}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {passwordAction && (
        <AdminPasswordModal
          message={
            passwordAction === "generate"
              ? "Masukkan password admin untuk membuat jadwal giliran piket."
              : passwordAction === "members"
                ? "Masukkan password admin untuk menyimpan daftar giliran piket."
                : "Masukkan password admin untuk menyimpan pengaturan giliran piket."
          }
          confirmLabel={passwordAction === "generate" ? "Generate" : "Simpan"}
          onCancel={() => setPasswordAction(null)}
          onAuthorized={handleAuthorized}
        />
      )}
    </div>
  );
}
