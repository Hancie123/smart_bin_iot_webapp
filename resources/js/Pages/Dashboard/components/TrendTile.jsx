import Icon from '../../../Components/Icon';

/**
 * Headline figure with an optional sparkline of the range, a meter, and a status line.
 * `meter` = { value, max, label } fills toward a threshold; past it the fill turns to warning.
 */
export default function TrendTile({ icon, label, value, unit, delta, trend, meter, status, detail }) {
    return (
        <div className="flex flex-col rounded-md border border-hairline bg-surface p-4 shadow-card sm:p-5">
            <div className="flex items-center gap-2 text-ink-2">
                <Icon name={icon} className="size-4 text-muted" />
                <p className="text-[13px] font-medium">{label}</p>
            </div>

            <div className="mt-3 flex items-end justify-between gap-3">
                <p className="text-[1.75rem] leading-none font-semibold tracking-tight text-ink">
                    {value}
                    {unit && <span className="ml-0.5 text-base font-medium text-muted">{unit}</span>}
                </p>
                {trend && trend.length > 1 && <Sparkline values={trend} />}
            </div>

            {delta && <Delta {...delta} />}
            {meter && <Meter {...meter} />}

            <div className="mt-auto flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-xs text-muted">
                {status}
                {detail && <span className="truncate">{detail}</span>}
            </div>
        </div>
    );
}

/**
 * Range trend in the accent hue: a 2px line over a 10% wash, the latest point marked.
 */
function Sparkline({ values }) {
    const points = values.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined);

    if (points.length < 2) {
        return null;
    }

    const ys = points.map(([, v]) => v);
    const min = Math.min(...ys);
    const span = Math.max(...ys) - min || 1;
    const last = values.length - 1;
    // Leave 2 units top and bottom so the stroke and end dot never touch the edge.
    const y = (v) => 2 + (1 - (v - min) / span) * 26;
    const line = points.map(([i, v], n) => `${n ? 'L' : 'M'}${(i / last) * 100},${y(v)}`).join('');
    const [endX, endY] = points.at(-1);

    return (
        <div className="relative h-8 w-24 shrink-0" aria-hidden="true">
            <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="size-full overflow-visible">
                <path d={`${line}L${(endX / last) * 100},30L${(points[0][0] / last) * 100},30Z`} fill="var(--accent)" opacity="0.1" />
                <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            </svg>
            <span
                className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-accent ring-2 ring-surface"
                style={{ left: `${(endX / last) * 100}%`, top: `${(y(endY) / 30) * 100}%` }}
            />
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
        <p className="mt-2.5 flex items-center gap-1.5 text-xs text-ink-2">
            <span className="inline-flex items-center gap-0.5 rounded bg-wash px-1.5 py-0.5 font-semibold text-ink">
                {direction && <Icon name={direction} className="size-3" strokeWidth={2.4} />}
                {change === null ? (value === 0 ? 'No change' : 'New') : `${change > 0 ? '+' : ''}${change}%`}
            </span>
            <span className="text-muted">
                vs {label} ({previous.toLocaleString()})
            </span>
        </p>
    );
}

function Meter({ value, max, label }) {
    const share = Math.min(value / max, 1);
    const over = value >= max;

    return (
        <div className="mt-3">
            <div
                className="h-1.5 overflow-hidden rounded-full bg-accent-soft"
                role="meter"
                aria-valuemin={0}
                aria-valuemax={max}
                aria-valuenow={Math.min(value, max)}
                aria-label={label}
            >
                <div
                    className="h-full rounded-full transition-[width]"
                    style={{ width: `${Math.max(share * 100, 2)}%`, background: over ? 'var(--status-warning)' : 'var(--accent)' }}
                />
            </div>
            <p className="mt-1.5 text-[11px] text-muted">{label}</p>
        </div>
    );
}
