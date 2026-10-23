import { useId } from 'react';
import Icon from '../../../Components/Icon';

/**
 * Headline figure with a meter and status line, and an optional full-width trend along the bottom.
 * `meter` = { value, max, label } fills toward a threshold; past it the fill turns to warning.
 */
export default function TrendTile({ icon, label, value, unit, delta, trend, meter, status, detail }) {
    return (
        <div className={`flex flex-col overflow-hidden rounded-md border border-hairline bg-surface px-4 pt-3 ${trend ? '' : 'pb-3'}`}>
            <div className="flex items-center gap-1.5 text-ink-2">
                <Icon name={icon} className="size-3.5 text-muted" />
                <p className="text-xs font-medium">{label}</p>
            </div>

            <p className="mt-1.5 text-xl leading-none font-semibold tracking-tight text-ink">
                {value}
                {unit && <span className="ml-0.5 text-xs font-medium text-muted">{unit}</span>}
            </p>

            {delta && <Delta {...delta} />}
            {meter && <Meter {...meter} />}

            {(status || detail) && (
                <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
                    {status}
                    {detail && <span className="truncate">{detail}</span>}
                </div>
            )}

            {trend && <Sparkline values={trend} />}
        </div>
    );
}

/**
 * Range trend in the accent hue, nearly edge to edge: a smoothed 2px line over a fading wash.
 */
function Sparkline({ values }) {
    const gradient = `spark-${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
    const points = values.map((v, i) => [i, v]).filter(([, v]) => v !== null && v !== undefined);

    if (points.length < 2) {
        return null;
    }

    const ys = points.map(([, v]) => v);
    const min = Math.min(...ys);
    const span = Math.max(...ys) - min || 1;
    const last = values.length - 1;
    // Keep the curve between 4 and 30 of 40 units, so the line never touches the edges.
    const xy = ([i, v]) => [(i / last) * 100, 4 + (1 - (v - min) / span) * 26];
    const coords = points.map(xy);
    const line = smooth(coords);
    const [firstX] = coords[0];
    const [lastX] = coords.at(-1);

    return (
        <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="-mx-2 mt-auto block h-9 w-[calc(100%+1rem)] pt-1" aria-hidden="true">
            <defs>
                <linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.18" />
                    <stop offset="100%" stopColor="var(--accent)" stopOpacity="0" />
                </linearGradient>
            </defs>
            <path d={`${line}L${lastX},40L${firstX},40Z`} fill={`url(#${gradient})`} />
            <path d={line} fill="none" stroke="var(--accent)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
    );
}

/**
 * A smooth path through the points (Catmull-Rom as cubic Béziers), with control points clamped to
 * the vertical range of their neighbours so the curve never overshoots the data.
 */
function smooth(coords) {
    let d = `M${coords[0][0]},${coords[0][1]}`;

    for (let i = 0; i < coords.length - 1; i++) {
        const [x0, y0] = coords[Math.max(0, i - 1)];
        const [x1, y1] = coords[i];
        const [x2, y2] = coords[i + 1];
        const [x3, y3] = coords[Math.min(coords.length - 1, i + 2)];
        const lo = Math.min(y1, y2);
        const hi = Math.max(y1, y2);
        const clamp = (y) => Math.min(hi, Math.max(lo, y));

        d += `C${x1 + (x2 - x0) / 6},${clamp(y1 + (y2 - y0) / 6)} ${x2 - (x3 - x1) / 6},${clamp(y2 - (y3 - y1) / 6)} ${x2},${y2}`;
    }

    return d;
}

function Delta({ value, previous, label }) {
    if (previous === null || previous === undefined) {
        return null;
    }

    const change = previous === 0 ? null : Math.round(((value - previous) / previous) * 100);
    const direction = value > previous ? 'arrowUp' : value < previous ? 'arrowDown' : null;

    return (
        <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-ink-2">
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
        <div className="mt-2">
            <div
                className="h-1 overflow-hidden rounded-full bg-accent-soft"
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
