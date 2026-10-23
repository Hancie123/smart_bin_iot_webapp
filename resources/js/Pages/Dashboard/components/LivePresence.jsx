import { Link } from '@inertiajs/react';
import { timeAgo } from '../../../Components/Dashboard/time';
import Icon from '../../../Components/Icon';
import { useLive } from '../../../live/LiveProvider';

/**
 * Which rooms are occupied right now, updated the moment motion arrives over the live channel.
 */
export default function LivePresence({ rooms }) {
    const { connected } = useLive();
    const states = useRoomStates(rooms);

    return (
        <section className="rounded-md border border-hairline bg-surface shadow-card p-4 sm:p-5">
            <header className="mb-3 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold text-ink">Live now</h2>
                    <p className="mt-0.5 text-xs text-ink-2">{connected ? 'Updates instantly as sensors report' : 'Room presence from the latest readings'}</p>
                </div>
                <Link href="/floor-plan" className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
                    Floor plan →
                </Link>
            </header>

            {states.length === 0 ? (
                <div className="rounded-md bg-wash px-4 py-5 text-sm text-ink-2">
                    Create rooms and assign sensors to see presence per room.{' '}
                    <Link href="/rooms" className="font-medium text-accent-soft-ink underline-offset-2 hover:underline">
                        Set up rooms
                    </Link>
                </div>
            ) : (
                <ul className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2 2xl:grid-cols-3">
                    {states.map((room) => (
                        <li
                            key={room.id}
                            className={`flex items-center gap-3 rounded-md border px-3 py-2.5 ${
                                room.occupied ? 'border-[var(--accent)] bg-accent-soft' : 'border-hairline'
                            }`}
                        >
                            <span className="relative flex size-2.5 shrink-0">
                                {room.occupied && <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60 motion-reduce:hidden" />}
                                <span className={`relative inline-flex size-2.5 rounded-full ${room.occupied ? 'bg-accent' : 'bg-[var(--baseline)]'}`} />
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-ink">{room.name}</span>
                                <span className="block text-xs text-ink-2">
                                    {room.occupied ? 'Occupied now' : room.lastMotion ? `Last motion ${timeAgo(room.lastMotion)}` : 'No motion yet'}
                                </span>
                            </span>
                            {room.temperature !== null && (
                                <span className="flex shrink-0 items-center gap-0.5 text-xs text-ink-2 tabular-nums">
                                    <Icon name="thermometer" className="size-3.5" />
                                    {room.temperature.toFixed(1)}°
                                </span>
                            )}
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}

/**
 * Rooms with occupancy and last motion overlaid from the live channel.
 */
export function useRoomStates(rooms) {
    const { roomActivity } = useLive();

    return rooms.map((room) => {
        const live = roomActivity[room.id];
        const liveMotion = live?.kind === 'motion' ? live : null;
        const occupied = liveMotion ? liveMotion.occupancy : room.occupied;
        const lastMotion = liveMotion?.occupancy ? liveMotion.at : room.lastMotion;

        return { ...room, occupied, lastMotion };
    });
}
