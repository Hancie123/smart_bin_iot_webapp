import { Link } from '@inertiajs/react';
import { useSettings } from '../../../Components/Dashboard/hooks';
import { timeAgo } from '../../../Components/Dashboard/time';
import Icon from '../../../Components/Icon';
import SeverityIcon from '../../../Components/ui/SeverityIcon';
import { useRoomStates } from './LivePresence';

const TONE = {
    good: 'var(--status-good)',
    warning: 'var(--status-warning)',
    critical: 'var(--status-critical)',
};

/**
 * The one-line answer to "is everything okay at home?", with the vitals behind it.
 */
export default function StatusOverview({ alerts, lastMotion, sensors, rooms, now }) {
    const settings = useSettings();
    const roomStates = useRoomStates(rooms);
    const occupied = roomStates.filter((r) => r.occupied);
    const online = sensors.filter((s) => s.status === 'online').length;
    const offline = sensors.filter((s) => s.status === 'offline').length;
    const idle = sensors.length - online - offline;

    const quietMs = lastMotion ? now - new Date(lastMotion.t).getTime() : null;
    const inactive = sensors.length > 0 && (quietMs === null || quietMs > settings.inactivity_hours * 3_600_000);
    const critical = alerts.filter((a) => a.severity === 'critical').length;

    const status = critical > 0 ? 'critical' : alerts.length > 0 || offline > 0 || inactive ? 'warning' : 'good';
    const headline =
        alerts.length > 0
            ? `${alerts.length} open alert${alerts.length === 1 ? '' : 's'} need${alerts.length === 1 ? 's' : ''} attention`
            : offline > 0
              ? `${offline} sensor${offline === 1 ? ' is' : 's are'} not reporting`
              : inactive
                ? `No motion for over ${settings.inactivity_hours} hours`
                : 'All clear. Daily activity looks normal';

    return (
        <section aria-label="Home status" className="relative overflow-hidden rounded-md border border-hairline bg-surface shadow-card">
            <span className="absolute inset-y-0 left-0 w-1" style={{ background: TONE[status] }} aria-hidden="true" />

            <div className="flex flex-col gap-4 p-4 pl-5 sm:p-5 sm:pl-6 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-start gap-3">
                    <SeverityIcon severity={status} className="mt-0.5 size-5 shrink-0" />
                    <div>
                        <p className="text-base font-semibold text-ink">{headline}</p>
                        <p className="mt-0.5 text-sm text-ink-2">
                            {lastMotion ? (
                                <>
                                    Last movement {timeAgo(lastMotion.t, now)} in <span className="font-medium text-ink">{lastMotion.location}</span>
                                </>
                            ) : (
                                'No movement recorded yet'
                            )}
                            {alerts.length > 0 && (
                                <>
                                    {' · '}
                                    <Link href="/alerts" className="font-medium text-accent-soft-ink underline-offset-2 hover:underline">
                                        Review alerts
                                    </Link>
                                </>
                            )}
                        </p>
                    </div>
                </div>

                <dl className="grid grid-cols-3 divide-x divide-hairline rounded-md bg-wash py-2.5 lg:min-w-[26rem]">
                    <Vital icon="home" label="Rooms occupied" value={`${occupied.length}/${rooms.length}`} detail={occupied.map((r) => r.name).join(', ') || 'None right now'} />
                    <Vital icon="sensor" label="Sensors online" value={`${online}/${sensors.length}`} detail={offline > 0 ? `${offline} offline` : idle > 0 ? `${idle} idle` : 'All reporting'} />
                    <Vital icon="bell" label="Open alerts" value={alerts.length} detail={critical > 0 ? `${critical} critical` : alerts.length ? 'Needs review' : 'None'} />
                </dl>
            </div>
        </section>
    );
}

function Vital({ icon, label, value, detail }) {
    return (
        <div className="min-w-0 px-3 sm:px-4">
            <dt className="flex items-center gap-1.5 text-[11px] font-medium text-muted">
                <Icon name={icon} className="size-3.5 shrink-0" />
                <span className="truncate">{label}</span>
            </dt>
            <dd className="mt-1 text-lg leading-tight font-semibold text-ink">{value}</dd>
            <dd className="truncate text-[11px] text-ink-2" title={detail}>
                {detail}
            </dd>
        </div>
    );
}
