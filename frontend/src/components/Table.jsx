const BREAKPOINTS = {
  sm: { table: "hidden sm:block", cards: "sm:hidden" },
  md: { table: "hidden md:block", cards: "md:hidden" },
  lg: { table: "hidden lg:block", cards: "lg:hidden" },
};

export default function Table({
  columns,
  rows,
  rowKey,
  empty = "Belum ada data.",
  cardBreakpoint = "lg",
  renderMobileRow,
  className = "",
}) {
  const bp = BREAKPOINTS[cardBreakpoint] || BREAKPOINTS.lg;

  if (!rows.length) {
    return (
      <div
        className={`px-4 sm:px-5 py-8 text-center text-sm text-text-2 ${className}`}
      >
        {empty}
      </div>
    );
  }

  const primaryCol =
    columns.find((col) => col.mobile === "primary") ||
    columns.find((col) => col.mobile !== "hidden") ||
    columns[0];
  const detailCols = columns.filter(
    (col) =>
      col !== primaryCol && col.mobile !== "primary" && col.mobile !== "hidden",
  );

  return (
    <div className={className}>
      <div className={`${bp.table} overflow-x-auto`}>
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border">
              {columns.map((col) => (
                <th
                  key={col.key}
                  scope="col"
                  className={`px-4 sm:px-5 py-2.5 text-xs font-medium text-text-2 whitespace-nowrap ${
                    col.headerClassName || ""
                  }`}
                >
                  {col.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, index) => (
              <tr
                key={rowKey ? rowKey(row, index) : index}
                className="border-b border-border last:border-0 hover:bg-background"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-4 sm:px-5 py-3 align-middle text-sm text-text ${
                      col.className || ""
                    }`}
                  >
                    {col.render(row, index)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <ul className={`${bp.cards} divide-y divide-border`}>
        {rows.map((row, index) => (
          <li
            key={rowKey ? rowKey(row, index) : index}
            className="px-4 py-3"
          >
            {renderMobileRow ? (
              renderMobileRow(row, index)
            ) : (
              <>
                <div className="text-sm font-medium text-text break-words">
                  {primaryCol.render(row, index)}
                </div>
                {detailCols.length > 0 && (
                  <dl className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-xs text-text-2">
                    {detailCols.map((col) => (
                      <div
                        key={col.key}
                        className="flex items-center gap-1.5"
                      >
                        <dt>{col.header}</dt>
                        <dd
                          className={`font-medium text-text ${
                            col.className || ""
                          }`}
                        >
                          {col.render(row, index)}
                        </dd>
                      </div>
                    ))}
                  </dl>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
