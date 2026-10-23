import { usePage } from '@inertiajs/react';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import SeverityIcon from '../../../Components/ui/SeverityIcon';
import { useLive } from '../../../live/LiveProvider';

/**
 * Health of the data pipeline: the MQTT collector's heartbeat and the live browser connection.
 */
export default function CollectorCard() {
    const { collector } = usePage().props;
    const { connected } = useLive();

    return (
        <section className="grid gap-4 rounded-xl border border-hairline bg-surface shadow-card p-4 sm:grid-cols-2 sm:p-5">
            <div className="flex items-start gap-3">
                <SeverityIcon severity={collector.online ? 'good' : 'critical'} className="mt-0.5 size-5 shrink-0" />
                <div>
                    <p className="text-sm font-semibold text-ink">{collector.online ? 'Data collector running' : 'Data collector stopped'}</p>
                    <p className="mt-0.5 text-sm text-ink-2">
                        {collector.heartbeatAt ? (
                            <>
                                Last check-in <span title={formatDateTime(collector.heartbeatAt)}>{timeAgo(collector.heartbeatAt)}</span>
                                {collector.lastMessageAt && <>, last reading {timeAgo(collector.lastMessageAt)}</>}.
                            </>
                        ) : (
                            'Has never checked in.'
                        )}
                    </p>
                    {!collector.online && (
                        <p className="mt-1.5 text-xs text-muted">
                            Start it with <code className="rounded bg-wash px-1 py-0.5">php artisan carelink:mqtt-listen</code>. Readings sent while it is stopped are lost.
                        </p>
                    )}
                </div>
            </div>
            <div className="flex items-start gap-3">
                <SeverityIcon severity={connected ? 'good' : 'warning'} className="mt-0.5 size-5 shrink-0" />
                <div>
                    <p className="text-sm font-semibold text-ink">{connected ? 'Live updates connected' : 'Live updates unavailable'}</p>
                    <p className="mt-0.5 text-sm text-ink-2">
                        {connected ? 'Pages update every 3 seconds as readings arrive.' : 'Pages poll for new data every 3 seconds instead.'}
                    </p>
                    {!connected && (
                        <p className="mt-1.5 text-xs text-muted">
                            Start the websocket server with <code className="rounded bg-wash px-1 py-0.5">php artisan reverb:start</code>.
                        </p>
                    )}
                </div>
            </div>
        </section>
    );
}
