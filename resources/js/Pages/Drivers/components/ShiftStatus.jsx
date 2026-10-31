import { Link } from '@inertiajs/react';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import { isStale, silentMinutes } from '../../Trucks/components/FleetMap';

/**
 * A driver's shift state: on shift (or on shift with no signal), distance, last fix and speed.
 */
export default function ShiftStatus({ driver, position, now }) {
    if (!driver.shift) {
        return <StatusBadge status="neutral">Off shift</StatusBadge>;
    }

    const silent = position ? silentMinutes(position, now) : null;

    return (
        <>
            {position && isStale({ ...position, onShift: true }, now) ? (
                <StatusBadge status="warning">On shift · no signal {silent !== null ? `${silent} min` : 'yet'}</StatusBadge>
            ) : (
                <StatusBadge status="good">On shift since {formatDateTime(driver.shift.startedAt)}</StatusBadge>
            )}
            <Link href={`/shifts/${driver.shift.id}`} className="ml-2 text-xs font-medium text-accent-soft-ink hover:underline">
                View shift
            </Link>
            <p className="mt-0.5 text-xs text-muted tabular-nums">
                {(driver.shift.distanceMetres / 1000).toFixed(1)} km
                {position?.positionAt && ` · seen ${timeAgo(position.positionAt, Math.max(now, Date.now()))}`}
                {position?.speedKmh != null && ` · ${Math.round(position.speedKmh)} km/h`}
            </p>
        </>
    );
}
