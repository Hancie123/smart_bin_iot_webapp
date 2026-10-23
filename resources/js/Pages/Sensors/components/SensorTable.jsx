import { router, usePage } from '@inertiajs/react';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { useSettings } from '../../../Components/Dashboard/hooks';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import Icon from '../../../Components/Icon';

const TYPE_LABELS = {
    zigbee_motion: 'Zigbee motion',
    ir_motion: 'IR motion',
    environment: 'Temperature & humidity',
};

export default function SensorTable({ sensors, rooms, now }) {
    const { auth } = usePage().props;
    const manage = auth.can.manage;

    return (
        <section className="rounded-xl border border-hairline bg-surface shadow-card p-4 sm:p-5">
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
                                        {TYPE_LABELS[s.type] ?? s.type}
                                        {!manage && ` · ${s.room ?? 'Unassigned'}`}
                                    </p>
                                </div>
                                <StatusBadge status={s.online ? 'good' : 'critical'}>{s.online ? 'Online' : 'Offline'}</StatusBadge>
                            </div>
                            <dl className="mt-2 grid grid-cols-3 gap-2 text-xs">
                                <MobileStat label="Battery" value={s.battery === null ? '—' : <BatteryValue value={s.battery} />} />
                                <MobileStat label="Link" value={s.linkQuality ?? '—'} />
                                <MobileStat label="Last seen" value={timeAgo(s.lastSeenAt, now)} />
                            </dl>
                            {manage && (
                                <div className="mt-2 flex gap-2">
                                    <RoomSelect sensor={s} rooms={rooms} />
                                    <DeleteButton sensor={s} />
                                </div>
                            )}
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
                                <th className="py-2 pr-4 font-medium">Status</th>
                                {manage && <th className="py-2 font-medium"><span className="sr-only">Actions</span></th>}
                            </tr>
                        </thead>
                        <tbody>
                            {sensors.map((s) => (
                                <tr key={s.id} className="border-t border-hairline">
                                    <td className="py-2 pr-4 font-medium text-ink">{s.deviceId}</td>
                                    <td className="py-2 pr-4 text-ink-2">{TYPE_LABELS[s.type] ?? s.type}</td>
                                    <td className="py-2 pr-4 text-ink-2">
                                        {manage ? <RoomSelect sensor={s} rooms={rooms} /> : (s.room ?? <span className="text-muted">Unassigned</span>)}
                                    </td>
                                    <td className="py-2 pr-4 text-right tabular-nums text-ink-2">
                                        {s.battery === null ? '—' : <BatteryValue value={s.battery} />}
                                    </td>
                                    <td className="py-2 pr-4 text-right tabular-nums text-ink-2">{s.linkQuality ?? '—'}</td>
                                    <td className="py-2 pr-4 text-ink-2" title={formatDateTime(s.lastSeenAt)}>
                                        {timeAgo(s.lastSeenAt, now)}
                                    </td>
                                    <td className="py-2 pr-4">
                                        <StatusBadge status={s.online ? 'good' : 'critical'}>
                                            {s.online ? 'Online' : 'Offline'}
                                        </StatusBadge>
                                    </td>
                                    {manage && (
                                        <td className="py-2 text-right">
                                            <DeleteButton sensor={s} />
                                        </td>
                                    )}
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

function RoomSelect({ sensor, rooms }) {
    return (
        <select
            aria-label={`Room for ${sensor.deviceId}`}
            value={sensor.roomId ?? ''}
            onChange={(e) => router.put(`/sensors/${sensor.id}`, { room_id: e.target.value || null }, { preserveScroll: true })}
            className="h-8 w-full min-w-32 rounded-md border border-hairline bg-surface px-2 text-sm text-ink outline-none focus:border-[var(--accent)] focus:ring-3 focus:ring-[var(--accent-soft)]"
        >
            <option value="">Unassigned</option>
            {rooms.map((room) => (
                <option key={room.id} value={room.id}>
                    {room.name}
                </option>
            ))}
        </select>
    );
}

function DeleteButton({ sensor }) {
    const remove = () => {
        if (confirm(`Delete ${sensor.deviceId} and all of its readings? This cannot be undone. A sensor that is still running will register again on its next message.`)) {
            router.delete(`/sensors/${sensor.id}`, { preserveScroll: true });
        }
    };

    return (
        <button type="button" onClick={remove} className="grid size-8 shrink-0 place-items-center rounded-md text-muted hover:bg-wash hover:text-ink" aria-label={`Delete ${sensor.deviceId}`}>
            <Icon name="trash" className="size-4" />
        </button>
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
    if (value <= Number(useSettings().low_battery)) {
        return <StatusBadge status="warning">{value}%</StatusBadge>;
    }

    return `${value}%`;
}
