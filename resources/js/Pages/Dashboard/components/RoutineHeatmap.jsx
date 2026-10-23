import { Link } from '@inertiajs/react';
import { useMemo } from 'react';
import HourHeatmap, { dayRows, MAX_DAYS, Swatch } from './HourHeatmap';

// Sequential steps of the accent hue mixed into the surface: magnitude reads light to dark.
const STEPS = [18, 38, 62, 100];
const EMPTY = { background: 'var(--wash)' };
const step = (percent) => ({ background: `color-mix(in oklab, var(--accent) ${percent}%, var(--surface-1))` });

/**
 * Daily rhythm at a glance: one row per local day, one cell per hour, shaded by activations.
 * A missed morning or a restless night stands out against the usual pattern.
 */
export default function RoutineHeatmap({ activations, since, until, detailsHref }) {
    const { days, max, total } = useMemo(() => {
        const days = dayRows(since, until, () => 0);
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

        return { days, max: Math.max(0, ...days.flatMap((d) => d.hours)), total };
    }, [activations, since, until]);

    const fill = (count) => (count === 0 ? EMPTY : step(STEPS[Math.min(STEPS.length - 1, Math.floor((count / max) * STEPS.length - 1e-9))]));

    return (
        <section className="rounded-md border border-hairline bg-surface p-4 shadow-card sm:p-5">
            <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold text-ink">Daily rhythm</h2>
                    <p className="mt-0.5 text-xs text-ink-2">
                        Motion by hour{days.length === MAX_DAYS ? `, last ${MAX_DAYS} days` : ''}. The bar marks night hours.
                    </p>
                </div>
                <Link href={detailsHref} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
                    Routine →
                </Link>
            </header>

            {total === 0 ? (
                <div className="flex h-40 items-center justify-center rounded-md bg-wash text-sm text-muted">No motion recorded in this range</div>
            ) : (
                <>
                    <HourHeatmap days={days} fill={fill} describe={(count) => `${count} activation${count === 1 ? '' : 's'}`} />
                    <div className="mt-3 flex items-center gap-1.5 text-[11px] text-muted" aria-hidden="true">
                        Less
                        <Swatch style={EMPTY} />
                        {STEPS.map((percent) => (
                            <Swatch key={percent} style={step(percent)} />
                        ))}
                        More
                    </div>
                </>
            )}
        </section>
    );
}
