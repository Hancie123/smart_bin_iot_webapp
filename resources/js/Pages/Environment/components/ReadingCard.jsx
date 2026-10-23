import { useSettings } from '../../../Components/Dashboard/hooks';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { timeAgo } from '../../../Components/Dashboard/time';
import Icon from '../../../Components/Icon';

/**
 * The latest temperature and humidity for one room.
 */
export default function ReadingCard({ reading, now, color }) {
    const coldThreshold = Number(useSettings().cold_threshold);
    const cold = reading.temperature !== null && reading.temperature < coldThreshold;

    return (
        <div className="rounded-md border border-hairline bg-surface shadow-card p-4 sm:p-5">
            <div className="flex items-center justify-between gap-3">
                <p className="flex min-w-0 items-center gap-2 text-sm font-medium text-ink">
                    <span className="size-2.5 shrink-0 rounded-sm" style={{ background: color }} />
                    <span className="truncate">{reading.location}</span>
                </p>
                <span className="shrink-0 text-xs text-muted">{timeAgo(reading.t, now)}</span>
            </div>

            <dl className="mt-4 grid grid-cols-2 gap-3">
                <div>
                    <dt className="flex items-center gap-1.5 text-xs text-ink-2">
                        <Icon name="thermometer" className="size-3.5" />
                        Temperature
                    </dt>
                    <dd className="mt-1 text-2xl font-semibold tracking-tight text-ink">
                        {reading.temperature === null ? '—' : `${reading.temperature.toFixed(1)}°C`}
                    </dd>
                </div>
                <div>
                    <dt className="flex items-center gap-1.5 text-xs text-ink-2">
                        <DropIcon />
                        Humidity
                    </dt>
                    <dd className="mt-1 text-2xl font-semibold tracking-tight text-ink">
                        {reading.humidity === null ? '—' : `${Math.round(reading.humidity)}%`}
                    </dd>
                </div>
            </dl>

            <div className="mt-3 min-h-5">
                {cold ? (
                    <StatusBadge status="warning">Below {coldThreshold}°C</StatusBadge>
                ) : (
                    reading.temperature !== null && <StatusBadge status="good">Comfortable</StatusBadge>
                )}
            </div>
        </div>
    );
}

function DropIcon() {
    return (
        <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 2.7s-6.5 7.3-6.5 11.8a6.5 6.5 0 0 0 13 0C18.5 10 12 2.7 12 2.7z" />
        </svg>
    );
}
