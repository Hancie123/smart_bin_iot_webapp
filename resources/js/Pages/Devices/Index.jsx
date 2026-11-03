import { Head, Link, usePoll } from '@inertiajs/react';
import { SENSOR_LABELS } from '../../Components/Bins/status';
import StatTile from '../../Components/Dashboard/StatTile';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import Card, { EmptyState } from '../../Components/ui/Card';
import AppLayout from '../../Layouts/AppLayout';

const COLUMNS = ['Status', 'Device', 'Bin', 'Sensors', 'Connection', 'Last contact', 'Last reading'];

const STATUS = {
    online: { badge: 'good', label: 'Online' },
    offline: { badge: 'critical', label: 'Offline' },
    never: { badge: 'neutral', label: 'Never connected' },
};

/**
 * Every bin's device and whether it is in touch. A device going quiet sends nothing, so the
 * page also polls to turn it offline on time.
 */
export default function Devices({ generatedAt, offlineMinutes, devices, pendingDevices = [], rejectedDevices = [] }) {
    usePoll(30000, { only: ['generatedAt', 'devices', 'pendingDevices', 'rejectedDevices'] });

    const now = new Date(generatedAt).getTime();
    const count = (status) => devices.filter((d) => d.status === status).length;
    const offline = devices.filter((d) => d.status === 'offline');

    return (
        <>
            <Head title="Devices" />

            <PageHeader title="Devices" subtitle={`The sensor device in each bin. Online means it was in touch within the last ${offlineMinutes} minutes.`} />

            <div className="space-y-4 sm:space-y-6">
                <section aria-label="Device status" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-3">
                    <StatTile icon="sensor" label="Online" value={count('online')} detail={`of ${devices.length} bin${devices.length === 1 ? '' : 's'}`} />
                    <StatTile
                        icon="alert"
                        label="Offline"
                        value={offline.length}
                        status={offline.length > 0 && <StatusBadge status="critical">Check power and Wi-Fi</StatusBadge>}
                        detail={offline.length ? offline.map((d) => d.name ?? d.binCode).join(', ') : 'None'}
                    />
                    <StatTile icon="clock" label="Never connected" value={count('never')} detail="Issue a token and flash the sensor" />
                </section>

                <section className="overflow-hidden rounded-md border border-hairline bg-surface">
                    {devices.length === 0 ? (
                        <EmptyState plain icon="sensor" title="No bins yet">
                            Add a bin on the Bins page; its device shows here once it connects.
                        </EmptyState>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[960px] text-left text-sm">
                                <thead className="bg-table-head text-[11px] font-semibold tracking-wide text-white uppercase">
                                    <tr>
                                        {COLUMNS.map((label) => (
                                            <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5">
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-hairline">
                                    {devices.map((device) => (
                                        <DeviceRow key={device.binId} device={device} now={now} />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {pendingDevices.length > 0 && (
                    <Card title="Devices waiting to be added" subtitle="Reporting over MQTT under codes no bin has. Add them on the Bins page.">
                        <ul className="divide-y divide-hairline text-sm">
                            {pendingDevices.map((device) => (
                                <li key={device.code} className="flex items-center justify-between gap-3 py-2">
                                    <span className="font-mono font-medium text-ink">{device.code}</span>
                                    <span className="text-xs text-muted">
                                        Last seen {timeAgo(device.lastSeenAt, now)} · {device.messages} message{device.messages === 1 ? '' : 's'}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}

                {rejectedDevices.length > 0 && (
                    <Card title="Rejected connections" subtitle="Posted with a missing, wrong or replaced token. Flash them with the token from their bin's page.">
                        <ul className="divide-y divide-hairline text-sm">
                            {rejectedDevices.map((device) => (
                                <li key={device.ip} className="py-2">
                                    <span className="block font-mono font-medium text-ink tabular-nums">{device.ip}</span>
                                    <span className="block truncate text-xs text-muted">
                                        {device.reason} · last tried {timeAgo(device.lastSeenAt, now)} · {device.attempts} attempt{device.attempts === 1 ? '' : 's'}
                                        {device.userAgent && ` · ${device.userAgent}`}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}
            </div>
        </>
    );
}

Devices.layout = (page) => <AppLayout>{page}</AppLayout>;

function DeviceRow({ device, now }) {
    const status = STATUS[device.status];

    return (
        <tr className="h-16 align-middle">
            <td className="py-2.5 pr-4 pl-4 whitespace-nowrap sm:pl-5">
                <StatusBadge status={status.badge}>{status.label}</StatusBadge>
            </td>
            <td className="max-w-56 px-4 py-2.5">
                {device.status === 'never' ? (
                    <span className="text-muted">{device.hasToken ? 'Token issued, waiting for the device' : 'No token issued'}</span>
                ) : (
                    <>
                        <p className="truncate font-medium text-ink">{device.name ?? 'Unnamed device'}</p>
                        <p className="mt-0.5 truncate text-xs text-muted">{[device.model, device.version && `v${device.version}`].filter(Boolean).join(' · ') || '—'}</p>
                    </>
                )}
            </td>
            <td className="px-4 py-2.5">
                <Link href={`/bins/${device.binId}`} className="font-medium text-ink hover:underline">
                    {device.binName}
                </Link>
                <p className="mt-0.5 font-mono text-xs text-muted">{device.binCode}</p>
            </td>
            <td className="max-w-56 px-4 py-2.5 text-xs text-ink-2">
                {device.sensors?.length ? device.sensors.map((key) => SENSOR_LABELS[key] ?? key).join(', ') : <span className="text-muted">—</span>}
            </td>
            <td className="px-4 py-2.5 whitespace-nowrap">
                {device.transport ? (
                    <>
                        <p className="text-ink">{device.transport === 'mqtt' ? 'MQTT' : 'HTTPS'}</p>
                        {device.ip && <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">{device.ip}</p>}
                    </>
                ) : (
                    <span className="text-muted">—</span>
                )}
            </td>
            <td className="px-4 py-2.5 whitespace-nowrap">
                {device.seenAt ? (
                    <>
                        <p className="text-ink">{timeAgo(device.seenAt, now)}</p>
                        <p className="mt-0.5 text-xs text-muted tabular-nums">{formatDateTime(device.seenAt)}</p>
                    </>
                ) : (
                    <span className="text-muted">Never</span>
                )}
            </td>
            <td className="px-4 py-2.5 pr-4 whitespace-nowrap sm:pr-5">
                {device.lastReadingAt ? timeAgo(device.lastReadingAt, now) : <span className="text-muted">None yet</span>}
            </td>
        </tr>
    );
}
