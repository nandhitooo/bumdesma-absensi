import PodoRukunLogo from "../assets/podo-rukun.webp";
import { useAuth } from "../context/useAuth";
import { useModal } from "../context/useModal";

const navItems = [
  {
    label: "Dashboard",
    icon: "fa-gauge-high",
    page: "dashboard",
    roles: ["admin", "pimpinan"],
  },
  {
    label: "Pegawai",
    icon: "fa-users",
    page: "pegawai",
    roles: ["admin", "pimpinan"],
  }, // was admin-only
  {
    label: "Absensi",
    icon: "fa-clipboard-check",
    page: "absensi",
    roles: ["admin", "pimpinan"],
  },
  {
    label: "Piket",
    icon: "fa-broom",
    page: "piket",
    roles: ["admin", "pimpinan"],
  },
  {
    label: "Izin/Cuti",
    icon: "fa-calendar-xmark",
    page: "cuti",
    roles: ["admin", "pimpinan"],
  },
  {
    label: "Laporan",
    icon: "fa-chart-bar",
    page: "laporan",
    roles: ["admin", "pimpinan"],
  },
  {
    label: "Pengaturan",
    icon: "fa-gear",
    page: "pengaturan",
    roles: ["admin", "pimpinan"],
  },
];

export default function Sidebar({ activePage, setPage, open, setOpen }) {
  const { user, logout } = useAuth();
  const { confirm } = useModal();
  const visibleItems = navItems.filter((item) =>
    item.roles.includes(user?.role),
  );

  const handleLogout = async () => {
    const confirmed = await confirm("Apakah Anda yakin ingin keluar?", {
      title: "Log Out",
      confirmLabel: "Keluar",
      cancelLabel: "Batal",
      danger: true,
    });
    if (confirmed) {
      logout();
      setOpen?.(false);
    }
  };

  const itemClass = (active) =>
    `relative flex items-center gap-2.5 px-3 py-2.5 rounded-control text-left text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-primary ${
      active
        ? "bg-white/10 text-white"
        : "text-white/70 hover:bg-white/5 hover:text-white"
    }`;

  return (
    <div
      className={`fixed inset-y-0 left-0 z-30 w-64 min-h-screen transform bg-primary transition-transform duration-200 md:relative md:translate-x-0 md:w-44 ${
        open ? "translate-x-0" : "-translate-x-full"
      }`}
    >
      <div className="flex flex-col items-center py-5 px-3">
        <div className="w-16 h-16 flex items-center justify-center overflow-hidden mb-1 ">
          <img
            src={PodoRukunLogo}
            alt="BUMDESMA Logo"
            className="w-full h-full object-contain"
            onError={(e) => {
              e.target.style.display = "none";
              e.target.parentNode.innerHTML =
                '<i class="fa-solid fa-leaf text-primary-soft text-2xl"></i>';
            }}
          />
        </div>
      </div>

      <nav className="flex flex-col mt-2 px-2 gap-0.5">
        {visibleItems.map((item) => (
          <button
            key={item.page}
            onClick={() => {
              setPage(item.page);
              setOpen?.(false);
            }}
            className={itemClass(activePage === item.page)}
            aria-current={activePage === item.page ? "page" : undefined}
          >
            {activePage === item.page && (
              <span
                className="absolute left-0 top-1.5 bottom-1.5 w-0.5 rounded-full bg-white"
                aria-hidden="true"
              />
            )}
            <i className={`fa-solid ${item.icon} w-4 text-center`}></i>
            {item.label}
          </button>
        ))}

        <div className="mt-2 pt-2 border-t border-white/10">
          <button
            onClick={handleLogout}
            className={`${itemClass(false)} w-full`}
          >
            <i className="fa-solid fa-right-from-bracket w-4 text-center"></i>
            Log Out
          </button>
        </div>
      </nav>
    </div>
  );
}
