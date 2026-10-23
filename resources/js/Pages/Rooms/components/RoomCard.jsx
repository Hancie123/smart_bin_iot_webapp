import Icon from '../../../Components/Icon';
import Button from '../../../Components/ui/Button';

export const KIND_LABELS = { bedroom: 'Bedroom', bathroom: 'Bathroom', kitchen: 'Kitchen', living: 'Living area', hallway: 'Hallway', other: 'Other' };

export default function RoomCard({ room, onEdit, onDelete }) {
    return (
        <article className="flex flex-col rounded-md border border-hairline bg-surface shadow-card p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                    <h3 className="truncate text-base font-semibold text-ink">{room.name}</h3>
                    <p className="text-xs text-ink-2">
                        {KIND_LABELS[room.kind]}
                        {room.plan ? ` · ${room.plan.w}×${room.plan.h} at (${room.plan.x}, ${room.plan.y})` : ' · auto-placed'}
                    </p>
                </div>
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-soft text-accent-soft-ink">
                    <Icon name={room.kind === 'bedroom' ? 'bed' : room.kind === 'bathroom' ? 'droplet' : 'home'} className="size-[18px]" />
                </span>
            </div>

            <ul className="mt-3 flex-1 space-y-1 text-sm">
                {room.sensors.length === 0 ? (
                    <li className="text-muted">No sensors assigned</li>
                ) : (
                    room.sensors.map((s) => (
                        <li key={s.id} className="flex items-center gap-2 text-ink-2">
                            <Icon name={s.type === 'environment' ? 'thermometer' : 'activity'} className="size-3.5 shrink-0 text-muted" />
                            <span className="truncate">{s.device_id}</span>
                        </li>
                    ))
                )}
            </ul>

            <div className="mt-4 flex gap-2">
                <Button size="sm" variant="secondary" icon="edit" onClick={onEdit}>
                    Edit
                </Button>
                <Button size="sm" variant="ghost" icon="trash" onClick={onDelete}>
                    Delete
                </Button>
            </div>
        </article>
    );
}
