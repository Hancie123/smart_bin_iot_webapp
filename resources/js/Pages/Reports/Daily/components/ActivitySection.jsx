import Card from '../../../../Components/ui/Card';

export default function ActivitySection({ activity, coldShare }) {
    const max = Math.max(1, ...activity.byLocation.map((l) => l.count));

    return (
        <Card title="Where activity happened" subtitle="Activations by location" className="print:break-inside-avoid">
            {activity.byLocation.length === 0 ? (
                <p className="text-sm text-muted">No motion recorded.</p>
            ) : (
                <ul className="space-y-3">
                    {activity.byLocation.map((l) => (
                        <li key={l.location}>
                            <div className="flex justify-between gap-3 text-sm">
                                <span className="truncate text-ink">{l.location}</span>
                                <span className="font-semibold text-ink tabular-nums">{l.count}</span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-wash">
                                <div className="h-full rounded-full bg-[var(--series-1)]" style={{ width: `${(l.count / max) * 100}%` }} />
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {coldShare > 0 && <p className="mt-4 text-xs text-ink-2">Temperature was below the cold threshold for about {coldShare}% of readings.</p>}
        </Card>
    );
}
