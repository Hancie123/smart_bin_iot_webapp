import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';

const TYPE_LABELS = {
    zigbee_motion: 'Zigbee motion',
    ir_motion: 'IR motion',
    environment: 'Temperature & humidity',
};

export default function SensorTable({ sensors, now }) {
    return (
        <section className="rounded-lg border border-hairline bg-surface p-4 sm:p-5">
            <header className="mb-3">
                <h2 className="text-sm font-semibold text-ink">Sensors</h2>
                <p className="mt-0.5 text-xs text-ink-2">
                    New sensors register themselves on their first message. Assign a room to group them on the charts.
                </p>
            </header>

            {sensors.length === 0 ? (
                <div className="flex h-24 items-center justify-center rounded-md bg-wash text-sm text-muted">
                    No sensors have reported yet. Start <code className="mx-1">php artisan carelink:mqtt-listen</code>.
                </div>
            ) : (
                <>
                <ul className="divide-y divide-hairline sm:hidden">
                    {sensors.map((s) => (
                        <li key={s.id} className="py-3">
                            <div className="flex items-start justify-between gap-3">
                                <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-ink">{s.deviceId}</p>
                                    <p className="text-xs text-ink-2">
                                        {TYPE_LABELS[s.type] ?? s.type} · {s.room ?? 'Unassigned'}
                                    </p>
                                </div>
                                <StatusBadge status={s.online ? 'good' : 'critical'}>{s.online ? 'Online' : 'Offline'}</StatusBadge>
                            </div>
                            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                                <MobileStat label="Battery" value={s.battery === null ? '—' : <BatteryValue value={s.battery} />} />
                                <MobileStat label="Link" value={s.linkQuality ?? '—'} />
                                <MobileStat label="Last seen" value={timeAgo(s.lastSeenAt, now)} />
                            </dl>
                        </li>
                    ))}
                </ul>
                <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full min-w-[640px] text-left text-sm">
                        <thead className="text-xs text-muted">
                            <tr>
                                <th className="py-2 pr-4 font-medium">Device</th>
                                <th className="py-2 pr-4 font-medium">Type</th>
                                <th className="py-2 pr-4 font-medium">Room</th>
                                <th className="py-2 pr-4 text-right font-medium">Battery</th>
                                <th className="py-2 pr-4 text-right font-medium">Link</th>
                                <th className="py-2 pr-4 font-medium">Last seen</th>
                                <th className="py-2 font-medium">Status</th>
                            </tr>
                        </thead>
                        <tbody>
                            {sensors.map((s) => (
                                <tr key={s.id} className="border-t border-hairline">
                                    <td className="py-2 pr-4 font-medium text-ink">{s.deviceId}</td>
                                    <td className="py-2 pr-4 text-ink-2">{TYPE_LABELS[s.type] ?? s.type}</td>
                                    <td className="py-2 pr-4 text-ink-2">{s.room ?? <span className="text-muted">Unassigned</span>}</td>
                                    <td className="py-2 pr-4 text-right tabular-nums text-ink-2">
                                        {s.battery === null ? '—' : <BatteryValue value={s.battery} />}
                                    </td>
                                    <td className="py-2 pr-4 text-right tabular-nums text-ink-2">{s.linkQuality ?? '—'}</td>
                                    <td className="py-2 pr-4 text-ink-2" title={formatDateTime(s.lastSeenAt)}>
                                        {timeAgo(s.lastSeenAt, now)}
                                    </td>
                                    <td className="py-2">
                                        <StatusBadge status={s.online ? 'good' : 'critical'}>
                                            {s.online ? 'Online' : 'Offline'}
                                        </StatusBadge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                </>
            )}
        </section>
    );
}

function MobileStat({ label, value }) {
    return (
        <div className="rounded-md bg-wash px-2.5 py-1.5">
            <dt className="text-muted">{label}</dt>
            <dd className="mt-0.5 font-medium text-ink-2 tabular-nums">{value}</dd>
        </div>
    );
}

function BatteryValue({ value }) {
    if (value <= 20) {
        return <StatusBadge status="warning">{value}%</StatusBadge>;
    }

    return `${value}%`;
}
