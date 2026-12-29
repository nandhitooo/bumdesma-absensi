import { useAuth } from "../context/useAuth";

export default function Topbar({ title }) {
  const { user } = useAuth();

  return (
    <header className="flex items-center justify-between gap-4 px-4 md:px-6 py-3 bg-surface border-b border-border">
      <h1 className="text-xl font-semibold text-text">{title}</h1>
      <div className="min-w-0 text-right">
        <div className="text-sm font-medium text-text truncate">
          {user?.name}
        </div>
        <div className="text-xs text-text-2 capitalize truncate">
          {user?.role}
        </div>
      </div>
    </header>
  );
}
