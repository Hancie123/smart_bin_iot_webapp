import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import { EmptyState } from '../../Components/ui/Card';
import Pagination from '../../Components/ui/Pagination';
import SeverityIcon from '../../Components/ui/SeverityIcon';
import AppLayout from '../../Layouts/AppLayout';

const STATUSES = [
    { value: 'open', label: 'Open' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'all', label: 'All' },
];

/**
 * SOS calls and incidents drivers sent from the road, with where the truck was. Each one also
 * raised an alert; resolving it here resolves the alert too.
 */
export default function Incidents({ incidents, filters, counts }) {
    const [resolving, setResolving] = useState(null);

    const filter = (status) => router.get('/incidents', status === 'open' ? {} : { status }, { preserveState: true, preserveScroll: true, replace: true });

    const resolve = (incident) =>
        router.post(`/incidents/${incident.id}/resolve`, {}, { preserveScroll: true, onStart: () => setResolving(incident.id), onFinish: () => setResolving(null) });

    return (
        <>
            <Head title="Incidents" />

            <PageHeader
                title="Incidents"
                subtitle={counts.open ? `${counts.open} open` : 'Nothing open'}
                actions={
                    <div className="flex rounded-md border border-hairline bg-surface p-0.5" role="radiogroup" aria-label="Show">
                        {STATUSES.map((status) => (
                            <button
                                key={status.value}
                                type="button"
                                role="radio"
                                aria-checked={filters.status === status.value}
                                onClick={() => filter(status.value)}
                                className={`h-8 rounded px-3 text-xs font-semibold transition-colors ${filters.status === status.value ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:bg-wash'}`}
                            >
                                {status.label}
                            </button>
                        ))}
                    </div>
                }
            />

            <div className="space-y-4">
                {incidents.data.length === 0 ? (
                    filters.status === 'open' ? (
                        <EmptyState variant="done" icon="siren" title="No open incidents">
                            SOS calls and incidents from the driver app appear here, and as critical alerts.
                        </EmptyState>
                    ) : (
                        <EmptyState icon="siren" title="No incidents">
                            Nothing has been reported yet.
                        </EmptyState>
                    )
                ) : (
                    <ul className="space-y-3">
                        {incidents.data.map((incident) => (
                            <li
                                key={incident.id}
                                className={`rounded-md border bg-surface p-4 sm:p-5 ${incident.kind === 'sos' && !incident.resolvedAt ? 'border-[var(--status-critical)]' : 'border-hairline'}`}
                            >
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div className="flex min-w-0 items-start gap-3">
                                        <SeverityIcon severity={incident.urgent ? 'critical' : 'warning'} className="mt-0.5 size-5 shrink-0" />
                                        <div className="min-w-0">
                                            <h2 className="text-sm font-semibold text-ink">
                                                {incident.kind === 'sos' ? 'SOS' : incident.label}
                                                <span className="font-normal text-ink-2"> · {incident.driver?.name ?? 'Unknown driver'}</span>
                                            </h2>
                                            <p className="mt-0.5 text-xs text-muted">
                                                <span title={formatDateTime(incident.createdAt)}>{timeAgo(incident.createdAt)}</span>
                                                {incident.truck ? ` · ${incident.truck}` : ''}
                                            </p>
                                            {incident.note && <p className="mt-2 text-sm whitespace-pre-wrap text-ink">{incident.note}</p>}
                                        </div>
                                    </div>

                                    {incident.resolvedAt ? (
                                        <StatusBadge status="good">
                                            Resolved {timeAgo(incident.resolvedAt)}
                                            {incident.resolvedBy ? ` by ${incident.resolvedBy}` : ''}
                                        </StatusBadge>
                                    ) : (
                                        <Button size="sm" icon="check" loading={resolving === incident.id} onClick={() => resolve(incident)}>
                                            Resolve
                                        </Button>
                                    )}
                                </div>

                                <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-hairline pt-3 text-xs">
                                    {incident.latitude !== null ? (
                                        <a
                                            href={`https://www.google.com/maps/search/?api=1&query=${incident.latitude},${incident.longitude}`}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="inline-flex items-center gap-1.5 font-medium text-ink hover:underline"
                                        >
                                            <Icon name="map" className="size-3.5" />
                                            {incident.latitude.toFixed(5)}, {incident.longitude.toFixed(5)}
                                            {incident.accuracyM ? ` (±${incident.accuracyM} m)` : ''}
                                        </a>
                                    ) : (
                                        <StatusBadge status="warning">Location unknown</StatusBadge>
                                    )}
                                    {incident.driver?.phone && (
                                        <a href={`tel:${incident.driver.phone.replace(/[^\d+]/g, '')}`} className="inline-flex items-center gap-1.5 font-medium text-ink hover:underline sm:ml-4">
                                            <Icon name="phone" className="size-3.5" />
                                            Call {incident.driver.phone}
                                        </a>
                                    )}
                                    {incident.driver && (
                                        <Button variant="ghost" size="sm" icon="message" href={`/dispatch?driver=${incident.driver.id}`} className="sm:ml-auto">
                                            Message
                                        </Button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}

                <Pagination paginator={incidents} />
            </div>
        </>
    );
}

Incidents.layout = (page) => <AppLayout>{page}</AppLayout>;
