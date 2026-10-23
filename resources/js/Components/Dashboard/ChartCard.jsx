import { Link } from '@inertiajs/react';

/**
 * A chart panel: title, optional legend, the plot, and a collapsible data table so every
 * value is reachable without hovering.
 */
export default function ChartCard({ title, subtitle, legend, table, empty, emptyMessage, detailsHref, children }) {
    return (
        <section className="rounded-md border border-hairline bg-surface shadow-card p-4 sm:p-5">
            <header className="mb-3 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold text-ink">{title}</h2>
                    {subtitle && <p className="mt-0.5 text-xs text-ink-2">{subtitle}</p>}
                </div>
                {detailsHref && (
                    <Link href={detailsHref} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
                        View details →
                    </Link>
                )}
            </header>

            {empty ? (
                <div className="flex h-56 items-center justify-center rounded-md bg-wash text-sm text-muted">
                    {emptyMessage}
                </div>
            ) : (
                <>
                    {legend}
                    <div className="h-64">{children}</div>
                    {table && (
                        <details className="mt-3 text-xs text-ink-2">
                            <summary className="cursor-pointer select-none text-muted hover:text-ink-2">
                                Show data table
                            </summary>
                            <div className="mt-2 max-h-64 overflow-auto">{table}</div>
                        </details>
                    )}
                </>
            )}
        </section>
    );
}

export function Legend({ items, colors, mark = 'rect' }) {
    if (items.length < 2) {
        return null;
    }

    return (
        <ul className="mb-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
            {items.map((item) => (
                <li key={item.name} className="flex items-center gap-1.5">
                    {mark === 'line' ? (
                        <span className="h-0.5 w-3 rounded-full" style={{ background: colors[item.slot] }} />
                    ) : (
                        <span className="size-2.5 rounded-sm" style={{ background: colors[item.slot] }} />
                    )}
                    {item.name}
                </li>
            ))}
        </ul>
    );
}

/**
 * Recharts tooltip content: values lead, series names follow, keyed with a short line.
 */
export function ChartTooltip({ active, payload, label, formatLabel, formatValue }) {
    if (!active || !payload?.length) {
        return null;
    }

    const rows = payload.filter((p) => p.value !== null && p.value !== undefined);

    return (
        <div className="min-w-36 rounded-md border border-hairline bg-surface px-3 py-2 text-xs shadow-lg">
            <p className="mb-1.5 text-muted">{formatLabel(label)}</p>
            <ul className="space-y-1">
                {rows.map((p) => (
                    <li key={p.dataKey} className="flex items-center gap-2">
                        <span className="h-0.5 w-3 shrink-0 rounded-full" style={{ background: p.color }} />
                        <span className="font-semibold tabular-nums text-ink">{formatValue(p.value)}</span>
                        <span className="text-ink-2">{p.name}</span>
                    </li>
                ))}
            </ul>
        </div>
    );
}

export function DataTable({ columns, rows }) {
    return (
        <table className="w-full text-left tabular-nums">
            <thead className="sticky top-0 bg-surface text-muted">
                <tr>
                    {columns.map((c) => (
                        <th key={c.key} className={`py-1 pr-3 font-medium ${c.align === 'right' ? 'text-right' : ''}`}>
                            {c.label}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map((row, i) => (
                    <tr key={i} className="border-t border-hairline">
                        {columns.map((c) => (
                            <td key={c.key} className={`py-1 pr-3 ${c.align === 'right' ? 'text-right' : ''}`}>
                                {c.format ? c.format(row[c.key], row) : (row[c.key] ?? '—')}
                            </td>
                        ))}
                    </tr>
                ))}
            </tbody>
        </table>
    );
}
