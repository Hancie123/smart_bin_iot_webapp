import Icon from '../Icon';

/**
 * Headline figure. `delta` = { value, previous, label } shows the change against a named period
 * in neutral ink, since more or less activity is not inherently good or bad.
 */
export default function StatTile({ label, value, detail, status, icon, delta }) {
    return (
        <div className="rounded-md border border-hairline bg-surface px-4 py-3.5 shadow-card">
            <div className="flex items-center gap-1.5 text-ink-2">
                {icon && <Icon name={icon} className="size-3.5 shrink-0 text-muted" />}
                <p className="truncate text-xs font-medium">{label}</p>
            </div>
            <p className="mt-1.5 text-xl leading-tight font-semibold tracking-tight text-ink">{value}</p>
            {delta && <Delta {...delta} />}
            {(status || detail) && (
                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                    {status}
                    {detail && <span className="truncate">{detail}</span>}
                </div>
            )}
        </div>
    );
}

function Delta({ value, previous, label }) {
    if (previous === null || previous === undefined) {
        return null;
    }

    const change = previous === 0 ? null : Math.round(((value - previous) / previous) * 100);
    const direction = value > previous ? 'arrowUp' : value < previous ? 'arrowDown' : null;

    return (
        <p className="mt-1 flex items-center gap-1 text-[11px] text-ink-2">
            {direction && <Icon name={direction} className="size-3.5" strokeWidth={2.2} />}
            <span className="font-semibold tabular-nums">
                {change === null ? (value === 0 ? 'No change' : 'New') : `${change > 0 ? '+' : ''}${change}%`}
            </span>
            <span className="text-muted">
                vs {label} ({previous.toLocaleString()})
            </span>
        </p>
    );
}
