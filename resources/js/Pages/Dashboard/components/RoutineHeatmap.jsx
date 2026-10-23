import { Link } from '@inertiajs/react';
import { useMemo, useRef, useState } from 'react';
import { isNightHour, useSettings } from '../../../Components/Dashboard/hooks';
import { formatHour } from '../../../Components/Dashboard/time';

const MAX_DAYS = 14;
// Sequential steps of the accent hue mixed into the surface: magnitude reads light to dark.
const STEPS = [18, 38, 62, 100];

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' });
const longDayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' });

/**
 * Daily rhythm at a glance: one row per local day, one cell per hour, shaded by activations.
 * A missed morning or a restless night stands out against the usual pattern.
 */
export default function RoutineHeatmap({ activations, since, until, detailsHref }) {
    const settings = useSettings();
    const [hover, setHover] = useState(null);
    const frame = useRef(null);

    const { days, max, total } = useMemo(() => {
        const start = new Date(since);
        start.setHours(0, 0, 0, 0);
        const days = [];

        for (let d = new Date(start); d <= new Date(until); d.setDate(d.getDate() + 1)) {
            days.push({ date: new Date(d), key: d.toDateString(), hours: Array(24).fill(0) });
        }

        const byKey = new Map(days.map((day) => [day.key, day]));
        let total = 0;

        for (const a of activations) {
            const t = new Date(a.t);
            const day = byKey.get(t.toDateString());
            if (day) {
                day.hours[t.getHours()] += a.count;
                total += a.count;
            }
        }

        const recent = days.slice(-MAX_DAYS);

        return { days: recent, max: Math.max(0, ...recent.flatMap((d) => d.hours)), total };
    }, [activations, since, until]);

    const fill = (count) => {
        if (count === 0) return 'var(--wash)';
        const step = STEPS[Math.min(STEPS.length - 1, Math.floor((count / max) * STEPS.length - 1e-9))];

        return `color-mix(in oklab, var(--accent) ${step}%, var(--surface-1))`;
    };

    return (
        <section className="rounded-md border border-hairline bg-surface p-4 shadow-card sm:p-5">
            <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold text-ink">Daily rhythm</h2>
                    <p className="mt-0.5 text-xs text-ink-2">
                        Motion by hour of day{days.length === MAX_DAYS ? `, last ${MAX_DAYS} days` : ''}. The bar marks night hours.
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    <Scale />
                    <Link href={detailsHref} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
                        Routine →
                    </Link>
                </div>
            </header>

            {total === 0 ? (
                <div className="flex h-40 items-center justify-center rounded-md bg-wash text-sm text-muted">No motion recorded in this range</div>
            ) : (
                <div ref={frame} className="relative" onMouseLeave={() => setHover(null)}>
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-[560px] table-fixed border-separate border-spacing-0.5 text-[11px] text-muted">
                        <thead>
                            <tr>
                                <th className="w-14" />
                                {Array.from({ length: 24 }, (_, hour) => (
                                    <th key={hour} className="pb-1 text-left font-normal tabular-nums">
                                        {hour % 3 === 0 ? formatHour(hour).replace(/:00/, '') : ''}
                                    </th>
                                ))}
                            </tr>
                            <tr aria-hidden="true">
                                <td />
                                {Array.from({ length: 24 }, (_, hour) => (
                                    <td key={hour} className="pb-1">
                                        {isNightHour(hour, settings) && <span className="block h-1 rounded-full bg-[var(--baseline)]" />}
                                    </td>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {days.map((day) => (
                                <tr key={day.key}>
                                    <th scope="row" className="pr-2 text-left font-normal whitespace-nowrap text-ink-2">
                                        {dayFormat.format(day.date)}
                                    </th>
                                    {day.hours.map((count, hour) => (
                                        <td key={hour} className="p-0">
                                            <span
                                                className={`block h-5 rounded-[3px] transition-shadow ${
                                                    hover?.day === day.key && hover.hour === hour ? 'ring-2 ring-ink' : ''
                                                }`}
                                                style={{ background: fill(count) }}
                                                onMouseEnter={(e) => {
                                                    const cell = e.currentTarget.getBoundingClientRect();
                                                    const box = frame.current.getBoundingClientRect();
                                                    setHover({ day: day.key, hour, count, date: day.date, x: cell.left - box.left + cell.width / 2, y: cell.top - box.top });
                                                }}
                                            >
                                                <span className="sr-only">
                                                    {formatHour(hour)}: {count} activations
                                                </span>
                                            </span>
                                        </td>
                                    ))}
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>

                    {hover && (
                        <div
                            className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-hairline bg-surface px-3 py-2 text-xs whitespace-nowrap shadow-lg"
                            style={{ left: hover.x, top: hover.y - 6 }}
                        >
                            <p className="text-muted">
                                {longDayFormat.format(hover.date)}, {formatHour(hover.hour)}–{formatHour((hover.hour + 1) % 24)}
                            </p>
                            <p className="mt-0.5">
                                <span className="font-semibold text-ink tabular-nums">{hover.count}</span>{' '}
                                <span className="text-ink-2">activation{hover.count === 1 ? '' : 's'}</span>
                            </p>
                        </div>
                    )}
                </div>
            )}
        </section>
    );
}

function Scale() {
    return (
        <div className="flex items-center gap-1.5 text-[11px] text-muted" aria-hidden="true">
            Less
            <span className="size-3 rounded-[3px] bg-wash" />
            {STEPS.map((step) => (
                <span key={step} className="size-3 rounded-[3px]" style={{ background: `color-mix(in oklab, var(--accent) ${step}%, var(--surface-1))` }} />
            ))}
            More
        </div>
    );
}
