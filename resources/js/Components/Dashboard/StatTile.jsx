import Icon from '../Icon';

/**
 * Headline figure. `delta` = { value, previous, label } shows the change against a named period
 * in neutral ink, since more or less activity is not inherently good or bad.
 */
export default function StatTile({ label, value, detail, status, icon, delta }) {
    return (
        <div className="rounded-md border border-hairline bg-surface shadow-card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-ink-2">{label}</p>
                {icon && (
                    <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-soft-ink">
                        <Icon name={icon} className="size-[18px]" />
                    </span>
                )}
            </div>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-[1.7rem]">{value}</p>
            {delta && <Delta {...delta} />}
            <div className="mt-1.5 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                {status}
                {detail && <span>{detail}</span>}
            </div>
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
        <p className="mt-1 flex items-center gap-1 text-xs text-ink-2">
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
