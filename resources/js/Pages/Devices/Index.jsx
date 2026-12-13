import { Head, Link, router, usePoll } from '@inertiajs/react';
import { SENSOR_LABELS } from '../../Components/Bins/status';
import StatTile from '../../Components/Dashboard/StatTile';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Card, { EmptyState } from '../../Components/ui/Card';
import { Select } from '../../Components/ui/Form';
import AppLayout from '../../Layouts/AppLayout';
import DeviceDetailModal from './components/DeviceDetailModal';

const COLUMNS = ['Status', 'Device', 'Bin', 'Sensors', 'Connection', 'Last contact', ''];

const STATUS = {
    online: { badge: 'good', label: 'Online' },
    offline: { badge: 'critical', label: 'Offline' },
    never: { badge: 'neutral', label: 'Never connected' },
};

/**
 * Every sensor device, whether it is in touch, and which bin it reports for. New devices
 * register themselves and wait here for a bin; changing the bin moves the device. A device
 * going quiet sends nothing, so the page also polls to turn it offline on time.
 */
export default function Devices({ generatedAt, offlineMinutes, devices, bins, binsWithoutDevice, selected = null, pendingDevices = [], rejectedDevices = [] }) {
    usePoll(30000, { only: ['generatedAt', 'devices', 'bins', 'binsWithoutDevice', 'pendingDevices', 'rejectedDevices', 'selected'] });

    // The detail dialog follows ?device=<id>, so live updates and polling refresh it too.
    const view = (id) => router.get('/devices', id ? { device: id } : {}, { only: ['generatedAt', 'selected'], preserveState: true, preserveScroll: true, replace: true });

    const now = new Date(generatedAt).getTime();
    const online = devices.filter((d) => d.status === 'online').length;
    const offline = devices.filter((d) => d.status === 'offline');
    const waiting = devices.filter((d) => !d.bin);

    return (
        <>
            <Head title="Devices" />

            <PageHeader
                title="Devices"
                subtitle={`Sensor devices and the bin each one reports for. Online means in touch within the last ${offlineMinutes} minutes.`}
            />

            <div className="space-y-4 sm:space-y-6">
                <section aria-label="Device status" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile icon="sensor" label="Online" value={online} detail={`of ${devices.length} device${devices.length === 1 ? '' : 's'}`} />
                    <StatTile
                        icon="alert"
                        label="Offline"
                        value={offline.length}
                        status={offline.length > 0 && <StatusBadge status="critical">Check power and Wi-Fi</StatusBadge>}
                        detail={offline.length ? offline.map((d) => d.name ?? `Device ${d.id}`).join(', ') : 'None'}
                    />
                    <StatTile
                        icon="clock"
                        label="Waiting for a bin"
                        value={waiting.length}
                        status={waiting.length > 0 && <StatusBadge status="warning">Assign below</StatusBadge>}
                        detail={waiting.length ? 'Readings are not saved until assigned' : 'Every device has a bin'}
                    />
                    <StatTile icon="trash" label="Bins without a device" value={binsWithoutDevice} detail={`of ${bins.length} bin${bins.length === 1 ? '' : 's'}`} />
                </section>

                <section className="overflow-hidden border-t border-table-head-border bg-surface">
                    {devices.length === 0 ? (
                        <EmptyState plain icon="sensor" title="No devices yet">
                            Power on a sensor device set up with the enrollment key. It registers itself and appears here to assign to a bin.
                        </EmptyState>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[1040px] text-left text-[13px]">
                                <thead className="border-b border-table-head-border bg-table-head-bg text-xs font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                                    <tr>
                                        {COLUMNS.map((label, index) => (
                                            <th key={index} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5">
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-table-row-border [&>tr:nth-child(even)]:bg-table-zebra">
                                    {devices.map((device) => (
                                        <DeviceRow key={device.id} device={device} bins={bins} now={now} onView={() => view(device.id)} />
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>

                {pendingDevices.length > 0 && (
                    <Card title="MQTT devices waiting to be added" subtitle="Publishing under codes no bin has. Add a bin with that code on the Bins page.">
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
                    <Card title="Rejected connections" subtitle="Posted with a missing, wrong or replaced token. Delete and re-register the device, or flash it with a new token.">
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

            <DeviceDetailModal device={selected} now={now} onClose={() => view(null)} />
        </>
    );
}

Devices.layout = (page) => <AppLayout>{page}</AppLayout>;

function DeviceRow({ device, bins, now, onView }) {
    const status = STATUS[device.status];
    const label = device.name ?? `Device ${device.id}`;

    const assign = (value) => {
        const binId = value ? Number(value) : null;
        const target = bins.find((b) => b.id === binId);
        const warning = target?.deviceName ? ` ${target.name} currently uses ${target.deviceName}, which will be left without a bin.` : '';
        const question = binId ? `Assign ${label} to ${target.name}?${warning}` : `Remove ${label} from ${device.bin.name}? Its readings stop being saved until you assign it again.`;
        if (confirm(question)) {
            router.put(`/devices/${device.id}/bin`, { bin_id: binId }, { preserveScroll: true });
        }
    };

    const remove = () => {
        if (confirm(`Delete ${label}? It stops being accepted at once. The bin keeps its readings, and the device can register again.`)) {
            router.delete(`/devices/${device.id}`, { preserveScroll: true });
        }
    };

    return (
        <tr className="h-10 align-middle transition-colors hover:bg-table-hover">
            <td className="py-2 pr-4 pl-4 whitespace-nowrap sm:pl-5">
                <StatusBadge status={status.badge}>{status.label}</StatusBadge>
            </td>
            <td className="max-w-56 px-4 py-2">
                <button type="button" onClick={onView} className="block max-w-full truncate text-left font-medium text-ink hover:underline">
                    {label}
                </button>
                <p className="mt-0.5 truncate text-xs text-muted">
                    {[device.model, device.version && `v${device.version}`, device.selfRegistered ? 'self-registered' : 'token issued by hand'].filter(Boolean).join(' · ')}
                </p>
            </td>
            <td className="min-w-52 px-4 py-2">
                <Select aria-label={`Bin for ${label}`} value={device.bin?.id ?? ''} onChange={(e) => assign(e.target.value)} className={device.bin ? '' : 'border-[var(--status-warning)]'}>
                    <option value="">{device.bin ? 'No bin (unassign)' : 'Choose a bin…'}</option>
                    {bins.map((bin) => (
                        <option key={bin.id} value={bin.id}>
                            {bin.name} ({bin.code}){bin.deviceName && bin.id !== device.bin?.id ? ` · has ${bin.deviceName}` : ''}
                        </option>
                    ))}
                </Select>
                {device.bin && (
                    <Link href={`/bins/${device.bin.id}`} className="mt-1 inline-block text-xs text-muted hover:text-ink hover:underline">
                        Last reading {device.bin.lastReadingAt ? timeAgo(device.bin.lastReadingAt, now) : 'not yet'} →
                    </Link>
                )}
            </td>
            <td className="max-w-56 px-4 py-2 text-xs text-ink-2">
                {device.sensors?.length ? device.sensors.map((key) => SENSOR_LABELS[key] ?? key).join(', ') : <span className="text-muted">—</span>}
            </td>
            <td className="px-4 py-2 whitespace-nowrap">
                {device.transport ? (
                    <>
                        <p className="text-ink">{device.transport === 'mqtt' ? 'MQTT' : 'HTTPS'}</p>
                        {device.ip && <p className="mt-0.5 font-mono text-xs text-muted tabular-nums">{device.ip}</p>}
                    </>
                ) : (
                    <span className="text-muted">—</span>
                )}
            </td>
            <td className="px-4 py-2 whitespace-nowrap">
                {device.seenAt ? (
                    <>
                        <p className="text-ink">{timeAgo(device.seenAt, now)}</p>
                        <p className="mt-0.5 text-xs text-muted tabular-nums">{formatDateTime(device.seenAt)}</p>
                    </>
                ) : (
                    <span className="text-muted">Never</span>
                )}
            </td>
            <td className="px-4 py-2 pr-4 text-right whitespace-nowrap sm:pr-5">
                <button type="button" onClick={onView} className="mr-1 inline-grid size-8 place-items-center rounded-md text-muted hover:bg-wash hover:text-ink" aria-label={`View ${label}`}>
                    <Icon name="eye" className="size-4" />
                </button>
                <button type="button" onClick={remove} className="inline-grid size-8 place-items-center rounded-md text-muted hover:bg-wash hover:text-ink" aria-label={`Delete ${label}`}>
                    <Icon name="trash" className="size-4" />
                </button>
            </td>
        </tr>
    );
}
