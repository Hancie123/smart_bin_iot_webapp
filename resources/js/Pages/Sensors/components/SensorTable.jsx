import { router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { useSettings } from '../../../Components/Dashboard/hooks';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import Icon from '../../../Components/Icon';

const TYPE_LABELS = {
    zigbee_motion: 'Zigbee motion',
    ir_motion: 'IR motion',
    environment: 'Temperature & humidity',
};

const TYPE_ICONS = {
    zigbee_motion: 'activity',
    ir_motion: 'sensor',
    environment: 'thermometer',
};

const COLUMNS = ['Device', 'Room', 'Status', 'Battery', 'Signal', 'Last seen'];

// Solid fills with white text; status hues are deepened so white text stays readable.
const STATUS_PILLS = {
    online: { label: 'Online', background: 'color-mix(in oklab, var(--status-good) 78%, black)' },
    idle: { label: 'Idle', background: '#52514e' },
    offline: { label: 'Offline', background: 'color-mix(in oklab, var(--status-critical) 88%, black)' },
    unknown: { label: 'Unknown', background: '#52514e' },
};

export default function SensorTable({ sensors, rooms, now }) {
    const { auth } = usePage().props;
    const manage = auth.can.manage;
    const [query, setQuery] = useState('');

    // Match the device, its type, room and status, so "kitchen", "offline" or "zigbee" all work.
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = sensors.filter((s) => {
        const text = [s.deviceId, TYPE_LABELS[s.type] ?? s.type, s.room ?? 'Unassigned', STATUS_PILLS[s.status]?.label].join(' ').toLowerCase();

        return terms.every((term) => text.includes(term));
    });

    return (
        <div className="space-y-3">
            {sensors.length > 0 && (
                <div className="flex items-center justify-end gap-3">
                    {query && (
                        <p className="mr-auto text-xs text-muted" aria-live="polite">
                            {shown.length} of {sensors.length} sensors
                        </p>
                    )}
                    <label className="relative w-full sm:w-72">
                        <span className="sr-only">Search sensors</span>
                        <Icon name="search" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search device, room or status"
                            className="h-9 w-full rounded-md border border-hairline bg-surface pr-3 pl-8.5 text-sm text-ink outline-none placeholder:text-muted focus:border-[var(--accent)]"
                        />
                    </label>
                </div>
            )}

            <section className="overflow-hidden rounded-md border border-hairline bg-surface shadow-card">
                {sensors.length === 0 ? (
                    <div className="m-4 flex h-24 items-center justify-center rounded-md bg-wash text-sm text-muted sm:m-5">
                        No sensors have reported yet. Start <code className="mx-1">php artisan carelink:mqtt-listen</code>.
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[820px] text-left text-sm">
                            <thead className="bg-table-head text-[11px] font-semibold tracking-wide text-white uppercase">
                                <tr>
                                    {COLUMNS.map((label) => (
                                        <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 sm:first:pl-5">
                                            {label}
                                        </th>
                                    ))}
                                    {manage && (
                                        <th scope="col" className="h-10 w-14 px-4 sm:pr-5">
                                            <span className="sr-only">Actions</span>
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-hairline">
                                {shown.length === 0 && (
                                    <tr>
                                        <td colSpan={COLUMNS.length + (manage ? 1 : 0)} className="px-5 py-10 text-center text-sm text-muted">
                                            No sensors match “{query}”.
                                        </td>
                                    </tr>
                                )}
                                {shown.map((s) => (
                                    <tr key={s.id} className="group h-16 transition-colors hover:bg-wash">
                                        <td className="py-2.5 pr-4 pl-4 sm:pl-5">
                                            <div className="flex items-center gap-3">
                                                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-wash text-ink-2 ring-1 ring-hairline ring-inset">
                                                    <Icon name={TYPE_ICONS[s.type] ?? 'sensor'} className="size-4" />
                                                </span>
                                                <div className="min-w-0">
                                                    <p className="truncate font-mono text-[13px] font-medium text-ink">{s.deviceId}</p>
                                                    <p className="mt-0.5 text-xs text-muted">{TYPE_LABELS[s.type] ?? s.type}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-4 py-2.5 text-ink">
                                            {manage ? <RoomSelect sensor={s} rooms={rooms} /> : (s.room ?? <span className="text-muted">Unassigned</span>)}
                                        </td>
                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                            <StatusPill status={s.status} />
                                        </td>
                                        <td className="px-4 py-2.5">{s.battery === null ? <span className="text-muted">—</span> : <BatteryValue value={s.battery} />}</td>
                                        <td className="px-4 py-2.5">{s.linkQuality === null ? <span className="text-muted">—</span> : <SignalValue value={s.linkQuality} />}</td>
                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                            <p className="text-ink">{timeAgo(s.lastSeenAt, now)}</p>
                                            <p className="mt-0.5 text-xs text-muted tabular-nums">{formatDateTime(s.lastSeenAt)}</p>
                                        </td>
                                        {manage && (
                                            <td className="px-4 py-2.5 text-right sm:pr-5">
                                                <DeleteButton sensor={s} />
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}

/**
 * Status as a solid pill with a white label, so colour never carries it alone.
 */
function StatusPill({ status }) {
    const { label, background } = STATUS_PILLS[status] ?? STATUS_PILLS.unknown;

    return (
        <span className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold text-white" style={{ background }}>
            <span className="size-1.5 rounded-full bg-white/85" />
            {label}
        </span>
    );
}

function RoomSelect({ sensor, rooms }) {
    return (
        <select
            aria-label={`Room for ${sensor.deviceId}`}
            value={sensor.roomId ?? ''}
            onChange={(e) => router.put(`/sensors/${sensor.id}`, { room_id: e.target.value || null }, { preserveScroll: true })}
            className="-ml-2 h-8 w-full max-w-44 min-w-32 cursor-pointer rounded-md border border-transparent bg-transparent px-2 text-sm text-ink outline-none hover:border-hairline hover:bg-surface focus:border-[var(--accent)] focus:bg-surface focus:ring-3 focus:ring-[var(--accent-soft)]"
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
        <button type="button" onClick={remove} className="ml-auto grid size-8 shrink-0 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-[var(--danger-soft)] hover:text-[var(--danger-ink)] focus-visible:opacity-100" aria-label={`Delete ${sensor.deviceId}`}>
            <Icon name="trash" className="size-4" />
        </button>
    );
}

function BatteryValue({ value }) {
    const low = value <= Number(useSettings().low_battery);

    return (
        <span className="flex items-center gap-2" title={low ? 'Low battery' : undefined}>
            <span className="h-1.5 w-10 overflow-hidden rounded-full bg-wash ring-1 ring-hairline ring-inset" aria-hidden="true">
                <span className="block h-full rounded-full" style={{ width: `${value}%`, background: low ? 'var(--status-warning)' : 'var(--status-good)' }} />
            </span>
            <span className="text-ink-2 tabular-nums">{value}%</span>
            {low && <StatusBadge status="warning">Low</StatusBadge>}
        </span>
    );
}

/**
 * Zigbee link quality (0-255) as four signal bars, with the raw value beside it.
 */
function SignalValue({ value }) {
    const bars = value >= 160 ? 4 : value >= 100 ? 3 : value >= 50 ? 2 : value > 0 ? 1 : 0;

    return (
        <span className="flex items-center gap-2" title={`Link quality ${value} of 255`}>
            <span className="flex h-3.5 items-end gap-0.5" aria-hidden="true">
                {[1, 2, 3, 4].map((bar) => (
                    <span key={bar} className={`w-[3px] rounded-sm ${bar <= bars ? 'bg-ink-2' : 'bg-hairline'}`} style={{ height: `${bar * 25}%` }} />
                ))}
            </span>
            <span className="text-ink-2 tabular-nums">{value}</span>
        </span>
    );
}
