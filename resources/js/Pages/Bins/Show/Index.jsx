import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import BinMap from '../../../Components/Bins/BinMap';
import {
    FillBadge,
    FillBar,
    OdourBadge,
    WASTE_TYPES,
    forecastText,
    formatCoordinates,
    formatDistance,
    hasLocation,
    mapsUrl,
    signalLabel,
} from '../../../Components/Bins/status';
import { useChartColors } from '../../../Components/Dashboard/colors';
import { useLiveData } from '../../../Components/Dashboard/hooks';
import RangeSelector from '../../../Components/Dashboard/RangeSelector';
import StatTile from '../../../Components/Dashboard/StatTile';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import Icon from '../../../Components/Icon';
import PageHeader from '../../../Components/PageHeader';
import Button from '../../../Components/ui/Button';
import Card, { EmptyState } from '../../../Components/ui/Card';
import AppLayout from '../../../Layouts/AppLayout';
import BinFormModal from '../components/BinFormModal';
import BinHistoryChart from './components/BinHistoryChart';

export default function BinShow({ range, since, generatedAt, bin, sensors = [], zones, history, collections, reports = [] }) {
    const { auth } = usePage().props;
    const loading = useLiveData();
    const colors = useChartColors();
    const [editing, setEditing] = useState(false);
    const [marking, setMarking] = useState(false);
    const now = new Date(generatedAt).getTime();
    const forecast = forecastText(bin, now);

    const remove = () => {
        if (confirm(`Delete ${bin.name} and all of its readings? A device that is still running will add the bin again on its next message.`)) {
            router.delete(`/bins/${bin.id}`);
        }
    };

    const markEmptied = () => {
        setMarking(true);
        router.post(`/bins/${bin.id}/collections`, {}, { preserveScroll: true, onFinish: () => setMarking(false) });
    };

    const newToken = () => {
        const warning = bin.hasDeviceToken ? ' The sensor using the current token stops being accepted until you flash the new one.' : '';
        if (confirm(`Issue a new device token for ${bin.name}?${warning}`)) {
            router.post(`/bins/${bin.id}/device-token`, {}, { preserveScroll: true });
        }
    };

    const rehome = () => {
        if (confirm(`Make the current position the place ${bin.name} belongs? Do this only if it was moved on purpose.`)) {
            router.put(`/bins/${bin.id}/home`, {}, { preserveScroll: true });
        }
    };

    return (
        <>
            <Head title={bin.name} />

            <PageHeader
                visible
                eyebrow={
                    <Button variant="ghost" size="sm" href="/bins" icon="arrowLeft" className="-ml-3 mb-1">
                        All bins
                    </Button>
                }
                title={bin.name}
                subtitle={[bin.code, `${WASTE_TYPES[bin.wasteType]?.label ?? 'General'} waste`, bin.zoneName, bin.address].filter(Boolean).join(' · ')}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <RangeSelector range={range} />
                        {auth.can.respond && (
                            <Button icon="check" loading={marking} onClick={markEmptied}>
                                Mark emptied
                            </Button>
                        )}
                        {auth.can.manage && (
                            <>
                                <Button variant="secondary" icon="edit" onClick={() => setEditing(true)}>
                                    Edit
                                </Button>
                                <Button variant="ghost" icon="trash" onClick={remove} aria-label={`Delete ${bin.name}`} />
                            </>
                        )}
                    </div>
                }
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Current readings" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile
                        icon="trash"
                        label="Fill level"
                        value={bin.fillPercent === null ? '—' : `${bin.fillPercent}%`}
                        status={<FillBadge level={bin.fillLevel} />}
                        detail={forecast ?? (bin.distanceCm !== null ? `${bin.distanceCm} cm to rubbish · ${bin.depthCm} cm deep` : `${bin.depthCm} cm deep`)}
                    />
                    <StatTile
                        icon="droplet"
                        label="Odour"
                        value={bin.gasPpm === null ? '—' : `${Math.round(bin.gasPpm)} ppm`}
                        status={<OdourBadge level={bin.odourLevel} />}
                        detail={bin.odourScore === null ? 'Gas sensor' : `Score ${bin.odourScore}/100${bin.lastEmptiedAt ? ` · emptied ${timeAgo(bin.lastEmptiedAt, now)}` : ''}`}
                    />
                    <StatTile icon="thermometer" label="Temperature" value={bin.temperature === null ? '—' : `${bin.temperature.toFixed(1)}°C`} detail="Inside the bin" />
                    <StatTile
                        icon="clock"
                        label="Last seen"
                        value={bin.lastSeenAt ? timeAgo(bin.lastSeenAt, now) : 'Never'}
                        status={bin.lastSeenAt && <StatusBadge status={bin.online ? 'good' : 'critical'}>{bin.online ? 'Reporting' : 'Offline'}</StatusBadge>}
                        detail={bin.lastSeenAt ? formatDateTime(bin.lastSeenAt) : 'Waiting for the first message'}
                    />
                </section>

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
                    <Card title="Location" subtitle="Updated by the bin's GPS on every message" className="xl:col-span-2">
                        <BinMap bins={[bin]} className="h-72" linkToBins={false} />
                    </Card>

                    <Card title="Details">
                        <dl className="space-y-3 text-sm">
                            <Detail label="Fill">
                                <FillBar bin={bin} className="w-36" />
                                {bin.fillRate !== null && <p className="mt-1 text-xs text-muted">Filling at {bin.fillRate}% an hour</p>}
                            </Detail>
                            <Detail label="Coordinates">
                                {hasLocation(bin) ? (
                                    <a href={mapsUrl(bin)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 tabular-nums hover:underline">
                                        {formatCoordinates(bin)}
                                        <Icon name="arrowRight" className="size-3.5 -rotate-45" />
                                    </a>
                                ) : (
                                    <span className="text-muted">No GPS fix yet</span>
                                )}
                            </Detail>
                            <Detail label="Address">{bin.address ?? <span className="text-muted">—</span>}</Detail>
                            <Detail label="MQTT topic">
                                <code className="text-xs">smart_bin/bin/{bin.code}</code>
                            </Detail>
                            <Detail label="HTTPS device token">
                                <StatusBadge status={bin.hasDeviceToken ? 'good' : 'neutral'}>{bin.hasDeviceToken ? 'Issued' : 'Not issued'}</StatusBadge>
                                {auth.can.manage && (
                                    <Button size="sm" variant="secondary" icon="lock" onClick={newToken} className="mt-2">
                                        {bin.hasDeviceToken ? 'New device token' : 'Issue device token'}
                                    </Button>
                                )}
                            </Detail>
                        </dl>
                    </Card>
                </div>

                <DeviceCard bin={bin} sensors={sensors} now={now} />

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
                    <Card title="Device health" subtitle="Battery, signal and sensors from the latest message">
                        <dl className="space-y-3 text-sm">
                            <Detail label="Battery">
                                {bin.battery === null ? (
                                    <span className="text-muted">Not reported</span>
                                ) : (
                                    <StatusBadge status={bin.lowBattery ? 'warning' : 'good'}>{bin.battery}%{bin.lowBattery ? ' · low' : ''}</StatusBadge>
                                )}
                            </Detail>
                            <Detail label="Signal">
                                {bin.rssi === null ? (
                                    <span className="text-muted">Not reported</span>
                                ) : (
                                    <StatusBadge status={{ good: 'good', fair: 'warning', weak: 'critical' }[bin.signalLevel]}>{signalLabel(bin)}</StatusBadge>
                                )}
                            </Detail>
                            <Detail label="Upright">
                                <StatusBadge status={bin.tilted ? 'critical' : 'good'}>{bin.tilted ? 'Knocked over or tampered with' : 'Upright'}</StatusBadge>
                            </Detail>
                            <Detail label="Position">
                                {bin.metresFromHome === null ? (
                                    <span className="text-muted">No home position yet</span>
                                ) : (
                                    <>
                                        <StatusBadge status={bin.moved ? 'critical' : 'good'}>
                                            {bin.moved ? `Moved ${formatDistance(bin.metresFromHome)} from home` : `Where it belongs (${formatDistance(bin.metresFromHome)} off)`}
                                        </StatusBadge>
                                        {bin.moved && auth.can.manage && (
                                            <Button size="sm" variant="secondary" icon="map" onClick={rehome} className="mt-2">
                                                Accept new position
                                            </Button>
                                        )}
                                    </>
                                )}
                            </Detail>
                        </dl>
                    </Card>

                    <Card
                        title="Collections"
                        subtitle="When this bin was emptied, and by whom"
                        className="xl:col-span-2"
                        actions={
                            <Link href={`/collections?bin=${bin.id}`} className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
                                Full history →
                            </Link>
                        }
                    >
                        {collections.length === 0 ? (
                            <EmptyState compact icon="trash" title="Not emptied yet">
                                Emptying is logged when the fill drops sharply or a driver marks it emptied.
                            </EmptyState>
                        ) : (
                            <ul className="-my-2 divide-y divide-hairline text-sm">
                                {collections.map((collection) => (
                                    <li key={collection.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                                        <span>
                                            <span className="text-ink">{formatDateTime(collection.collectedAt)}</span>
                                            <span className="ml-2 text-xs text-muted">{timeAgo(collection.collectedAt, now)}</span>
                                        </span>
                                        <span className="flex items-center gap-3 text-xs text-ink-2">
                                            {collection.fillBefore !== null && <span className="tabular-nums">{collection.fillBefore}% full before</span>}
                                            {collection.driver ? (
                                                <StatusBadge status="good">{collection.driver}</StatusBadge>
                                            ) : (
                                                <StatusBadge status="neutral">Detected by the sensor</StatusBadge>
                                            )}
                                            {collection.verified === false && <StatusBadge status="warning">Truck not seen at the bin</StatusBadge>}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </Card>
                </div>

                {reports.length > 0 && <ReportsCard reports={reports} canResolve={auth.can.manage} now={now} />}

                <BinHistoryChart metric="fill" history={history} since={since} until={generatedAt} range={range} colors={colors} />
                <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                    <BinHistoryChart metric="gas" history={history} since={since} until={generatedAt} range={range} colors={colors} />
                    <BinHistoryChart metric="temperature" history={history} since={since} until={generatedAt} range={range} colors={colors} />
                </div>
            </div>

            <BinFormModal open={editing} bin={bin} zones={zones} onClose={() => setEditing(false)} />
        </>
    );
}

BinShow.layout = (page) => <AppLayout>{page}</AppLayout>;

function Detail({ label, children }) {
    return (
        <div>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 text-ink">{children}</dd>
        </div>
    );
}

const SENSOR_STATUS = {
    reporting: { badge: 'good', label: 'Reporting' },
    silent: { badge: 'critical', label: 'Silent: check the wiring' },
    not_fitted: { badge: 'neutral', label: 'Not fitted' },
    unknown: { badge: 'neutral', label: 'No data' },
};

/**
 * Which device serves this bin, how it connects, and which of its sensors are working.
 */
function DeviceCard({ bin, sensors, now }) {
    const device = bin.device;

    return (
        <Card title="Device and sensors" subtitle="What the device in this bin says it is, and which sensors are sending values">
            <div className="grid gap-6 lg:grid-cols-2">
                {device ? (
                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                        <Detail label="Device">{device.name ?? <span className="text-muted">Not named</span>}</Detail>
                        <Detail label="Model">{device.model ?? <span className="text-muted">—</span>}</Detail>
                        <Detail label="Connection">
                            {device.transport === 'mqtt' ? 'MQTT' : 'HTTPS'}
                            {device.ip && <span className="ml-1 text-xs text-muted tabular-nums">from {device.ip}</span>}
                        </Detail>
                        <Detail label="Software">{device.version ?? <span className="text-muted">—</span>}</Detail>
                        <Detail label="Last contact">
                            {timeAgo(device.seenAt, now)}
                            <span className="block text-xs text-muted">{formatDateTime(device.seenAt)}</span>
                        </Detail>
                        <Detail label="Last reading">
                            {bin.lastSeenAt ? timeAgo(bin.lastSeenAt, now) : <span className="text-muted">None yet: the device only checks in</span>}
                        </Detail>
                    </dl>
                ) : (
                    <EmptyState compact icon="sensor" title="No device has connected yet">
                        {bin.hasDeviceToken ? 'Flash the device token into the sensor; it shows here after its first message.' : 'Issue a device token, then flash it into the sensor.'}
                    </EmptyState>
                )}

                <ul className="divide-y divide-hairline text-sm">
                    {sensors.map((sensor) => {
                        const status = SENSOR_STATUS[sensor.status];

                        return (
                            <li key={sensor.key} className="flex items-center justify-between gap-3 py-2">
                                <span className="text-ink">{SENSOR_LABELS[sensor.key] ?? sensor.key}</span>
                                <StatusBadge status={status.badge}>{status.label}</StatusBadge>
                            </li>
                        );
                    })}
                </ul>
            </div>
        </Card>
    );
}

const SENSOR_LABELS = {
    distance: 'Fill level (ultrasonic)',
    temperature: 'Temperature',
    gas: 'Odour (gas)',
    gps: 'GPS location',
    tilt: 'Tilt / tamper',
    battery: 'Battery',
};

const REPORT_KINDS = { damaged: 'Damaged', overflowing: 'Overflowing', blocked: 'Blocked', other: 'Other problem' };

/**
 * Problems drivers reported at this bin from the app, with their photos. Open reports are
 * alerts until resolved here.
 */
function ReportsCard({ reports, canResolve, now }) {
    return (
        <Card title="Driver reports" subtitle="Problems reported from the driver app. Open ones show as alerts until resolved.">
            <ul className="-my-2 divide-y divide-hairline">
                {reports.map((report) => (
                    <li key={report.id} className="flex flex-wrap items-start gap-4 py-3">
                        {report.photoUrl ? (
                            <a href={report.photoUrl} target="_blank" rel="noreferrer" className="shrink-0">
                                <img src={report.photoUrl} alt={`Photo of the ${REPORT_KINDS[report.kind] ?? report.kind} bin`} className="size-24 rounded-md object-cover ring-1 ring-hairline" loading="lazy" />
                            </a>
                        ) : (
                            <span className="grid size-24 shrink-0 place-items-center rounded-md bg-wash text-xs text-muted">No photo</span>
                        )}
                        <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="font-medium text-ink">{REPORT_KINDS[report.kind] ?? report.kind}</span>
                                {report.resolvedAt ? <StatusBadge status="good">Resolved</StatusBadge> : <StatusBadge status={report.kind === 'overflowing' ? 'critical' : 'warning'}>Open</StatusBadge>}
                            </div>
                            {report.note && <p className="mt-1 text-sm text-ink-2">{report.note}</p>}
                            <p className="mt-1 text-xs text-muted">
                                {report.reporter ?? 'A driver'} · {formatDateTime(report.createdAt)} · {timeAgo(report.createdAt, now)}
                            </p>
                        </div>
                        {canResolve && !report.resolvedAt && (
                            <Button size="sm" variant="secondary" icon="check" onClick={() => router.post(`/reports/${report.id}/resolve`, {}, { preserveScroll: true })}>
                                Resolve
                            </Button>
                        )}
                    </li>
                ))}
            </ul>
        </Card>
    );
}
