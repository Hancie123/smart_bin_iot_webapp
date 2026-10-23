import { Link } from '@inertiajs/react';
import { useMemo } from 'react';
import { OTHER, seriesFor } from '../../../Components/Dashboard/colors';

/**
 * Where the activity happened: each location's share of activations, ranked, with the same
 * colour it wears in the timeline so the two charts read together.
 */
export default function RoomActivity({ activations, slots, colors, detailsHref }) {
    const rows = useMemo(() => {
        const totals = new Map();

        for (const a of activations) {
            const name = seriesFor(a.location, slots);
            totals.set(name, (totals.get(name) ?? 0) + a.count);
        }

        return [...totals].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count);
    }, [activations, slots]);

    const total = rows.reduce((sum, r) => sum + r.count, 0);
    const max = rows[0]?.count ?? 0;

    return (
        <section className="flex flex-col rounded-md border border-hairline bg-surface p-4 shadow-card sm:p-5">
            <header className="mb-4 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold text-ink">Activity by room</h2>
                    <p className="mt-0.5 text-xs text-ink-2">Share of all motion in this range</p>
                </div>
                <Link href={detailsHref} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
                    Details →
                </Link>
            </header>

            {rows.length === 0 ? (
                <div className="flex flex-1 items-center justify-center rounded-md bg-wash py-10 text-sm text-muted">No motion recorded in this range</div>
            ) : (
                <ul className="space-y-3.5">
                    {rows.map((row) => {
                        const share = Math.round((row.count / total) * 100);

                        return (
                            <li key={row.name} title={`${row.name}: ${row.count.toLocaleString()} activations (${share}%)`}>
                                <div className="mb-1.5 flex items-baseline justify-between gap-3 text-[13px]">
                                    <span className="flex min-w-0 items-center gap-2 text-ink">
                                        <span className="size-2.5 shrink-0 rounded-sm" style={{ background: colors[slotOf(row.name, slots)] }} />
                                        <span className="truncate">{row.name}</span>
                                    </span>
                                    <span className="shrink-0 text-ink-2 tabular-nums">
                                        <span className="font-semibold text-ink">{row.count.toLocaleString()}</span> · {share}%
                                    </span>
                                </div>
                                <div className="h-2 rounded-full bg-wash">
                                    <div
                                        className="h-full rounded-full"
                                        style={{ width: `${Math.max((row.count / max) * 100, 2)}%`, background: colors[slotOf(row.name, slots)] }}
                                    />
                                </div>
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}

function slotOf(name, slots) {
    return name === OTHER ? 'series-other' : slots[name];
}
