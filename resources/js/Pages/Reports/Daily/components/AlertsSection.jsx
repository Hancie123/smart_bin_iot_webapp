import Card from '../../../../Components/ui/Card';
import SeverityIcon, { SEVERITY_LABELS } from '../../../../Components/ui/SeverityIcon';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

export default function AlertsSection({ alerts }) {
    return (
        <Card title="Alerts raised" className="print:break-inside-avoid">
            {alerts.length === 0 ? (
                <p className="flex items-center gap-2 text-sm text-ink-2">
                    <SeverityIcon severity="good" className="size-4" />
                    No alerts were raised.
                </p>
            ) : (
                <ul className="divide-y divide-hairline">
                    {alerts.map((a) => (
                        <li key={a.id} className="flex gap-3 py-2.5 first:pt-0 last:pb-0">
                            <SeverityIcon severity={a.severity} className="mt-0.5 size-4 shrink-0" />
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-medium text-ink">
                                    {a.title} <span className="text-xs font-normal text-muted">· {SEVERITY_LABELS[a.severity]} · {timeFormat.format(new Date(a.triggeredAt))}</span>
                                </p>
                                <p className="text-sm text-ink-2">{a.message}</p>
                            </div>
                            <span className="shrink-0 text-xs text-muted">{a.resolved ? 'Resolved' : 'Open'}</span>
                        </li>
                    ))}
                </ul>
            )}
        </Card>
    );
}
