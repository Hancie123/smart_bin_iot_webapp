import { Link } from '@inertiajs/react';
import { Line, LineChart, ResponsiveContainer, YAxis } from 'recharts';
import { SENSOR_LABELS } from '../../../Components/Bins/status';
import { useChartColors } from '../../../Components/Dashboard/colors';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import { EmptyState } from '../../../Components/ui/Card';
import Modal from '../../../Components/ui/Modal';

const DEVICE_STATUS = {
    online: { badge: 'good', label: 'Online' },
    offline: { badge: 'critical', label: 'Offline' },
    never: { badge: 'neutral', label: 'Never connected' },
};

const SENSOR_STATUS = {
    reporting: { badge: 'good', label: 'Reporting' },
    silent: { badge: 'critical', label: 'Silent: check the wiring' },
    not_fitted: { badge: 'neutral', label: 'Not fitted' },
    unknown: { badge: 'neutral', label: 'No data' },
};

// How each sensor's latest value reads, and which reading field its sparkline follows.
const SENSOR_VALUES = {
    distance: { series: 'fill', slot: 'series-1', format: (s) => `${s.fill ?? '—'}% full · ${Number(s.value).toFixed(1)} cm` },
    temperature: { series: 'temperature', slot: 'series-4', format: (s) => `${Number(s.value).toFixed(1)} °C` },
    gas: { series: 'gas', slot: 'series-2', format: (s) => `${Math.round(s.value)} ppm` },
    gps: { format: (s) => `${Number(s.value).toFixed(5)}, ${Number(s.longitude).toFixed(5)}` },
    tilt: { format: (s) => (s.value ? 'Knocked over' : 'Upright') },
    battery: { series: 'battery', slot: 'series-3', format: (s) => `${s.value}%` },
};

/**
 * One device in detail: what it is, the bin it reports for, each connected sensor's latest
 * value with a sparkline of the bin's recent readings, and those readings in a table.
 */
export default function DeviceDetailModal({ device, now, onClose }) {
    const colors = useChartColors();

    if (!device) return null;

    const status = DEVICE_STATUS[device.status];
    const series = [...device.readings].reverse();
    // Sensors the device has, or that sent values; the rest are noise in a detail view.
    const sensors = device.sensors.filter((s) => s.status !== 'not_fitted');

    return (
        <Modal
            open
            onClose={onClose}
            size="lg"
            title={device.name ?? `Device ${device.id}`}
            description={[device.model, device.version && `v${device.version}`].filter(Boolean).join(' · ') || null}
        >
            <div className="space-y-6">
                <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
                    <Detail label="Status">
                        <StatusBadge status={status.badge}>{status.label}</StatusBadge>
                    </Detail>
                    <Detail label="Bin">
                        {device.bin ? (
                            <Link href={`/bins/${device.bin.id}`} className="font-medium hover:underline">
                                {device.bin.name} <span className="font-mono text-xs text-muted">{device.bin.code}</span>
                            </Link>
                        ) : (
                            <span className="text-muted">Not assigned</span>
                        )}
                    </Detail>
                    <Detail label="Last contact">{device.seenAt ? timeAgo(device.seenAt, now) : <span className="text-muted">Never</span>}</Detail>
                    <Detail label="Connection">
                        {device.transport ? (device.transport === 'mqtt' ? 'MQTT' : 'HTTPS') : '—'}
                        {device.ip && <span className="ml-1 font-mono text-xs text-muted">{device.ip}</span>}
                    </Detail>
                    <Detail label="Hardware id">{device.uid ? <span className="font-mono text-xs">{device.uid}</span> : <span className="text-muted">Token issued by hand</span>}</Detail>
                    <Detail label="Added">{device.registeredAt ? formatDateTime(device.registeredAt) : '—'}</Detail>
                </dl>

                {!device.bin ? (
                    <EmptyState compact icon="sensor" title="Waiting for a bin">
                        This device checks in but its readings are not saved. Assign it to a bin to see its sensor data.
                    </EmptyState>
                ) : (
                    <>
                        <section aria-label="Connected sensors">
                            <h3 className="mb-2 text-sm font-semibold text-ink">Connected sensors</h3>
                            {sensors.length === 0 ? (
                                <p className="text-sm text-muted">The device has not said which sensors it has, and none has sent a value yet.</p>
                            ) : (
                                <ul className="grid gap-3 sm:grid-cols-2">
                                    {sensors.map((sensor) => (
                                        <SensorCard key={sensor.key} sensor={sensor} series={series} colors={colors} now={now} />
                                    ))}
                                </ul>
                            )}
                        </section>

                        <section aria-label="Recent readings">
                            <h3 className="mb-2 text-sm font-semibold text-ink">
                                Latest readings <span className="font-normal text-muted">({device.readings.length}, newest first)</span>
                            </h3>
                            {device.readings.length === 0 ? (
                                <p className="text-sm text-muted">No readings yet.</p>
                            ) : (
                                <div className="max-h-72 overflow-auto rounded-md border border-hairline">
                                    <table className="w-full min-w-[520px] text-left text-xs">
                                        <thead className="sticky top-0 border-b border-table-head-border bg-table-head-bg font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                                            <tr>
                                                {['Time', 'Fill', 'Temp', 'Gas', 'Battery', 'Signal'].map((label) => (
                                                    <th key={label} scope="col" className="h-8 px-3 font-semibold whitespace-nowrap">
                                                        {label}
                                                    </th>
                                                ))}
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-table-row-border [&>tr:nth-child(even)]:bg-table-zebra tabular-nums">
                                            {device.readings.map((r) => (
                                                <tr key={r.id} className="transition-colors hover:bg-table-hover">
                                                    <td className="px-3 py-1.5 whitespace-nowrap text-ink">{formatDateTime(r.time)}</td>
                                                    <td className="px-3 py-1.5">{r.fill === null ? '—' : `${r.fill}%`}</td>
                                                    <td className="px-3 py-1.5">{r.temperature === null ? '—' : `${Number(r.temperature).toFixed(1)} °C`}</td>
                                                    <td className="px-3 py-1.5">{r.gas === null ? '—' : `${Math.round(r.gas)} ppm`}</td>
                                                    <td className="px-3 py-1.5">{r.battery === null ? '—' : `${r.battery}%`}</td>
                                                    <td className="px-3 py-1.5">{r.rssi === null ? '—' : `${r.rssi} dBm`}</td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </section>
                    </>
                )}
            </div>
        </Modal>
    );
}

function SensorCard({ sensor, series, colors, now }) {
    const status = SENSOR_STATUS[sensor.status];
    const display = SENSOR_VALUES[sensor.key];
    const points = display?.series ? series.filter((r) => r[display.series] !== null) : [];

    return (
        <li className="rounded-md border border-hairline p-3">
            <div className="flex items-start justify-between gap-2">
                <span className="text-xs text-muted">{SENSOR_LABELS[sensor.key] ?? sensor.key}</span>
                <StatusBadge status={status.badge}>{status.label}</StatusBadge>
            </div>
            <p className="mt-1 text-lg font-semibold text-ink tabular-nums">{sensor.value === null ? '—' : display.format(sensor)}</p>
            <p className="text-xs text-muted">{sensor.at ? `Updated ${timeAgo(sensor.at, now)}` : 'No value yet'}</p>
            {points.length > 1 && (
                <div className="mt-2 h-10" aria-hidden="true">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={points} margin={{ top: 2, right: 0, bottom: 2, left: 0 }}>
                            <YAxis hide domain={['auto', 'auto']} />
                            <Line type="monotone" dataKey={display.series} stroke={colors[display.slot]} strokeWidth={1.5} dot={false} isAnimationActive={false} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            )}
        </li>
    );
}

function Detail({ label, children }) {
    return (
        <div>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 text-ink">{children}</dd>
        </div>
    );
}
