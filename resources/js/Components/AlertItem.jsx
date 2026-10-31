import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { formatDateTime, timeAgo } from './Dashboard/time';
import Button from './ui/Button';
import SeverityIcon, { SEVERITY_LABELS } from './ui/SeverityIcon';

/**
 * One alert with its state, and acknowledge/resolve actions for admins and drivers.
 */
export default function AlertItem({ alert, compact = false }) {
    const { auth } = usePage().props;
    const [busy, setBusy] = useState(null);

    const act = (action) => {
        setBusy(action);
        router.post(`/alerts/${alert.id}/${action}`, {}, { preserveScroll: true, onFinish: () => setBusy(null) });
    };

    const resolved = Boolean(alert.resolvedAt);
    const acknowledged = Boolean(alert.acknowledgedAt);

    return (
        <article className={`flex gap-3 ${compact ? 'py-3' : 'p-4 sm:p-5'} ${resolved ? 'opacity-75' : ''}`}>
            <SeverityIcon severity={alert.severity} className="mt-0.5 size-5 shrink-0" />

            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <h3 className="text-sm font-semibold text-ink">{alert.title}</h3>
                    <span className="text-xs text-muted">
                        {SEVERITY_LABELS[alert.severity]} · <time title={formatDateTime(alert.triggeredAt)}>{timeAgo(alert.triggeredAt)}</time>
                    </span>
                </div>
                <p className="mt-1 text-sm text-ink-2">{alert.message}</p>

                {!compact && (
                    <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted">
                        {resolved ? (
                            <span>
                                Resolved {timeAgo(alert.resolvedAt)} by {alert.resolvedBy}
                            </span>
                        ) : acknowledged ? (
                            <span>
                                Acknowledged {timeAgo(alert.acknowledgedAt)} by {alert.acknowledgedBy}
                            </span>
                        ) : (
                            <span className="font-medium text-ink-2">Needs attention</span>
                        )}
                        {alert.notified && <span>· Notification sent</span>}
                    </p>
                )}
            </div>

            {auth.can.respond && !resolved && (
                <div className="flex shrink-0 flex-col gap-1.5 sm:flex-row sm:items-start">
                    {!acknowledged && (
                        <Button size="sm" variant="secondary" icon="check" loading={busy === 'acknowledge'} onClick={() => act('acknowledge')}>
                            <span className="hidden sm:inline">Acknowledge</span>
                            <span className="sm:hidden">Ack</span>
                        </Button>
                    )}
                    {!compact && (
                        <Button size="sm" variant="ghost" loading={busy === 'resolve'} onClick={() => act('resolve')}>
                            Resolve
                        </Button>
                    )}
                </div>
            )}
        </article>
    );
}
