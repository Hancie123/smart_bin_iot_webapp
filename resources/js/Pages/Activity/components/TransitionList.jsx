import Icon from '../../../Components/Icon';
import Card, { EmptyState } from '../../../Components/ui/Card';

/**
 * The most common moves between rooms (one room, then another within 30 minutes).
 */
export default function TransitionList({ transitions, colors, slots }) {
    const max = Math.max(1, ...transitions.map((t) => t.count));

    return (
        <Card title="Movement between rooms" subtitle="Most frequent paths, counted when the next room activates within 30 minutes">
            {transitions.length === 0 ? (
                <EmptyState icon={<Icon name="route" className="size-6 text-muted" />} title="No room-to-room movement yet">
                    Paths appear once two or more rooms with motion sensors are in use.
                </EmptyState>
            ) : (
                <ol className="space-y-3">
                    {transitions.map((t) => (
                        <li key={`${t.from}-${t.to}`}>
                            <div className="flex items-center justify-between gap-3 text-sm">
                                <span className="flex min-w-0 items-center gap-1.5 text-ink">
                                    <Dot color={colors[slots[t.from]]} />
                                    <span className="truncate">{t.from}</span>
                                    <Icon name="arrowRight" className="size-3.5 shrink-0 text-muted" />
                                    <Dot color={colors[slots[t.to]]} />
                                    <span className="truncate">{t.to}</span>
                                </span>
                                <span className="shrink-0 font-semibold text-ink tabular-nums">{t.count}</span>
                            </div>
                            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-wash">
                                <div className="h-full rounded-full bg-[var(--series-1)]" style={{ width: `${(t.count / max) * 100}%` }} />
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </Card>
    );
}

function Dot({ color }) {
    return <span className="size-2 shrink-0 rounded-sm" style={{ background: color ?? 'var(--series-other)' }} />;
}
