import { timeAgo } from '../../../Components/Dashboard/time';

/**
 * Each location's share of activations in the range, with its most recent motion.
 */
export default function LocationBreakdown({ locations, total, rangeLabel, colors, slots, now }) {
    return (
        <section className="rounded-xl border border-hairline bg-surface shadow-card p-4 sm:p-5">
            <header className="mb-4">
                <h2 className="text-sm font-semibold text-ink">By location</h2>
                <p className="mt-0.5 text-xs text-ink-2">Share of activations {rangeLabel}, and the most recent motion in each</p>
            </header>

            {locations.length === 0 ? (
                <div className="flex h-24 items-center justify-center rounded-md bg-wash text-sm text-muted">No motion recorded yet</div>
            ) : (
                <ul className="space-y-4">
                    {locations.map((l) => {
                        const share = total ? (l.count / total) * 100 : 0;

                        return (
                            <li key={l.location}>
                                <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 text-sm">
                                    <span className="flex min-w-0 items-center gap-2 font-medium text-ink">
                                        <span className="size-2.5 shrink-0 rounded-sm" style={{ background: colors[slots[l.location]] }} />
                                        <span className="truncate">{l.location}</span>
                                    </span>
                                    <span className="text-xs text-ink-2 tabular-nums">
                                        <span className="font-semibold text-ink">{l.count.toLocaleString()}</span> · {Math.round(share)}% · last{' '}
                                        {timeAgo(l.lastMotion, now)}
                                    </span>
                                </div>
                                <div className="mt-2 h-2 overflow-hidden rounded-full bg-wash">
                                    <div className="h-full rounded-full" style={{ width: `${share}%`, background: colors[slots[l.location]] }} />
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
