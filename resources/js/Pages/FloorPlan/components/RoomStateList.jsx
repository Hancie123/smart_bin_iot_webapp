import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import { HeatSwatch, heatLevel } from '../../../Components/FloorPlan';
import Card from '../../../Components/ui/Card';

const KIND_LABELS = { bedroom: 'Bedroom', bathroom: 'Bathroom', kitchen: 'Kitchen', living: 'Living area', hallway: 'Hallway', other: 'Other' };

/**
 * The floor plan's data as a list: every value is readable without the picture.
 */
export default function RoomStateList({ rooms }) {
    const sorted = [...rooms].sort((a, b) => new Date(b.lastMotion ?? 0) - new Date(a.lastMotion ?? 0));

    return (
        <Card title="Rooms" subtitle="Most recently active first" padded={false}>
            <ul className="divide-y divide-hairline">
                {sorted.map((room) => (
                    <li key={room.id} className="flex items-center gap-3 px-4 py-3 sm:px-5">
                        <HeatSwatch level={heatLevel(room)} />
                        <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-medium text-ink">{room.name}</p>
                            <p className="text-xs text-muted">
                                {KIND_LABELS[room.kind]} · {room.sensorCount} sensor{room.sensorCount === 1 ? '' : 's'}
                            </p>
                        </div>
                        <div className="shrink-0 text-right text-xs text-ink-2">
                            <p className={room.occupied ? 'font-semibold text-accent-soft-ink' : ''} title={formatDateTime(room.lastMotion)}>
                                {room.occupied ? 'Occupied now' : room.lastMotion ? timeAgo(room.lastMotion) : 'No motion yet'}
                            </p>
                            {room.temperature !== null && (
                                <p className="tabular-nums">
                                    {room.temperature.toFixed(1)}°C{room.humidity !== null ? ` · ${Math.round(room.humidity)}%` : ''}
                                </p>
                            )}
                        </div>
                    </li>
                ))}
            </ul>
        </Card>
    );
}
