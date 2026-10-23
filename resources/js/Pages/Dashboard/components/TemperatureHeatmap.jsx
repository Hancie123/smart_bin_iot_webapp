import { Link } from '@inertiajs/react';
import { useMemo } from 'react';
import { useSettings } from '../../../Components/Dashboard/hooks';
import HourHeatmap, { dayRows, MAX_DAYS, Swatch } from './HourHeatmap';

// Diverging scale: three steps per arm, mixed from the neutral midpoint toward each pole.
const STEPS = [35, 65, 100];
const NO_READING = { boxShadow: 'inset 0 0 0 1px var(--border)' };
const NEUTRAL = { background: 'var(--diverging-mid)' };
const tone = (pole, percent) => ({ background: `color-mix(in oklab, var(--diverging-${pole}) ${percent}%, var(--diverging-mid))` });

/**
 * Hourly indoor temperature, averaged across rooms, on a cool-to-warm scale. The cold end is
 * the configured cold threshold and the midpoint sits 3°C above it, so cold spells, overnight
 * dips and overheating read at a glance.
 */
export default function TemperatureHeatmap({ readings, since, until, detailsHref }) {
    const cold = Number(useSettings().cold_threshold);
    const mid = cold + 3;
    const arm = mid - cold;

    const { days, count } = useMemo(() => {
        const days = dayRows(since, until, () => []);
        const byKey = new Map(days.map((day) => [day.key, day]));
        let count = 0;

        for (const r of readings) {
            if (r.temperature === null) continue;

            const t = new Date(r.t);
            const day = byKey.get(t.toDateString());
            if (day) {
                day.hours[t.getHours()].push(r.temperature);
                count++;
            }
        }

        for (const day of days) {
            day.hours = day.hours.map((values) => (values.length ? values.reduce((sum, v) => sum + v, 0) / values.length : null));
        }

        return { days, count };
    }, [readings, since, until]);

    const fill = (value) => {
        if (value === null) return NO_READING;

        const distance = (value - mid) / arm;
        const level = Math.min(STEPS.length, Math.ceil(Math.abs(distance) * STEPS.length - 0.5));

        return level <= 0 ? NEUTRAL : tone(distance < 0 ? 'cool' : 'warm', STEPS[level - 1]);
    };

    return (
        <section className="rounded-md border border-hairline bg-surface p-4 shadow-card sm:p-5">
            <header className="mb-4 flex flex-wrap items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold text-ink">Temperature by hour</h2>
                    <p className="mt-0.5 text-xs text-ink-2">
                        Average across rooms{days.length === MAX_DAYS ? `, last ${MAX_DAYS} days` : ''}. The bar marks night hours.
                    </p>
                </div>
                <Link href={detailsHref} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
                    Environment →
                </Link>
            </header>

            {count === 0 ? (
                <div className="flex h-40 items-center justify-center rounded-md bg-wash text-sm text-muted">No temperature readings in this range</div>
            ) : (
                <>
                    <HourHeatmap days={days} fill={fill} describe={(value) => (value === null ? 'No reading' : `${value.toFixed(1)}°C`)} />
                    <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-muted" aria-hidden="true">
                        <span className="flex items-center gap-1.5">
                            ≤{cold}°
                            {[...STEPS].reverse().map((percent) => (
                                <Swatch key={`c${percent}`} style={tone('cool', percent)} />
                            ))}
                            <Swatch style={NEUTRAL} />
                            {STEPS.map((percent) => (
                                <Swatch key={`w${percent}`} style={tone('warm', percent)} />
                            ))}
                            ≥{mid + arm}°
                        </span>
                        <span className="flex items-center gap-1.5">
                            <Swatch style={NO_READING} />
                            No reading
                        </span>
                        <span>Midpoint {mid}°C</span>
                    </div>
                </>
            )}
        </section>
    );
}
