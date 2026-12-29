export default function Panel({
  title,
  actions,
  children,
  className = "",
  bodyClassName = "p-4 sm:p-5",
}) {
  return (
    <section
      className={`bg-surface border border-border rounded-panel ${className}`}
    >
      {(title || actions) && (
        <header className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-5 py-3 border-b border-border">
          {title && (
            <h2 className="text-base font-semibold text-text">{title}</h2>
          )}
          {actions && (
            <div className="flex items-center gap-2">{actions}</div>
          )}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}
