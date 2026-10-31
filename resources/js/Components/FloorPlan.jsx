import { timeAgo } from './Dashboard/time';

export const PLAN_COLS = 12;
export const PLAN_ROWS = 8;

/**
 * Lay out rooms on the 12 x 8 plan grid. Rooms with saved positions keep them; the rest are
 * auto-placed in 3 x 2 tiles below, growing the plan downward as needed.
 */
export function layoutRooms(rooms) {
    const placed = rooms.filter((r) => r.plan);
    const unplaced = rooms.filter((r) => !r.plan);
    let row = placed.reduce((max, r) => Math.max(max, r.plan.y + r.plan.h), 0);
    let col = 0;

    const auto = unplaced.map((room) => {
        if (col + 3 > PLAN_COLS) {
            col = 0;
            row += 2;
        }
        const plan = { x: col, y: row, w: 3, h: 2 };
        col += 3;

        return { ...room, plan, auto: true };
    });

    const all = [...placed, ...auto];
    const rows = Math.max(PLAN_ROWS, ...all.map((r) => r.plan.y + r.plan.h));

    return { rooms: all, rows };
}

/**
 * How recently a room saw motion, as a heat level 0-4 (4 = occupied now).
 */
export function heatLevel(room, now = Date.now()) {
    if (room.occupied) return 4;
    if (!room.lastMotion) return 0;

    const minutes = (now - new Date(room.lastMotion).getTime()) / 60000;

    return minutes < 15 ? 3 : minutes < 120 ? 2 : minutes < 720 ? 1 : 0;
}

// Sequential monochrome ramp: each step one notch more ink, so heat reads as order, not as category.
const HEAT_FILL = [
    'var(--surface-1)',
    'color-mix(in oklab, var(--accent) 10%, var(--surface-1))',
    'color-mix(in oklab, var(--accent) 22%, var(--surface-1))',
    'color-mix(in oklab, var(--accent) 38%, var(--surface-1))',
    'color-mix(in oklab, var(--accent) 60%, var(--surface-1))',
];

export const HEAT_LEGEND = [
    [4, 'Occupied now'],
    [3, 'Under 15 min'],
    [2, 'Under 2 h'],
    [1, 'Under 12 h'],
    [0, 'Quiet'],
];

export function HeatSwatch({ level }) {
    return <span className="size-3 shrink-0 rounded-sm border border-hairline" style={{ background: HEAT_FILL[level] }} />;
}

/**
 * The home as a grid of room tiles, shaded by how recently each room saw motion.
 */
export default function FloorPlan({ rooms, highlight, onSelect, showDetails = true }) {
    const { rooms: laidOut, rows } = layoutRooms(rooms);
    const now = Date.now();

    return (
        <div className="overflow-x-auto">
            <div
                className="relative min-w-[520px] rounded-md border border-hairline bg-wash"
                style={{ aspectRatio: `${PLAN_COLS} / ${rows}` }}
                role="list"
                aria-label="Floor plan"
            >
                {laidOut.map((room) => {
                    const level = heatLevel(room, now);
                    const { x, y, w, h } = room.plan;
                    const Tag = onSelect ? 'button' : 'div';

                    return (
                        <Tag
                            key={room.id}
                            role="listitem"
                            type={onSelect ? 'button' : undefined}
                            onClick={onSelect ? () => onSelect(room) : undefined}
                            className={`absolute flex flex-col overflow-hidden rounded-md border p-2 text-left transition-colors ${
                                highlight === room.id ? 'border-[var(--accent)] ring-2 ring-[var(--accent)]' : 'border-hairline'
                            } ${room.auto ? 'border-dashed' : ''} ${onSelect ? 'hover:border-[var(--accent)]' : ''}`}
                            style={{
                                left: `calc(${(x / PLAN_COLS) * 100}% + 3px)`,
                                top: `calc(${(y / rows) * 100}% + 3px)`,
                                width: `calc(${(w / PLAN_COLS) * 100}% - 6px)`,
                                height: `calc(${(h / rows) * 100}% - 6px)`,
                                background: HEAT_FILL[level],
                            }}
                        >
                            <span className="flex items-center gap-1.5 truncate text-xs font-semibold text-ink sm:text-sm">
                                {room.occupied && (
                                    <span className="relative flex size-2 shrink-0">
                                        <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-70 motion-reduce:hidden" />
                                        <span className="relative inline-flex size-2 rounded-full bg-accent" />
                                    </span>
                                )}
                                <span className="truncate">{room.name}</span>
                            </span>
                            {showDetails && (
                                <span className="mt-auto space-y-0.5 text-[11px] leading-tight text-ink-2">
                                    {room.temperature !== null && room.temperature !== undefined && (
                                        <span className="block tabular-nums">
                                            {room.temperature.toFixed(1)}°C{room.humidity !== null ? ` · ${Math.round(room.humidity)}%` : ''}
                                        </span>
                                    )}
                                    <span className="block truncate">
                                        {room.occupied ? 'Occupied' : room.lastMotion ? timeAgo(room.lastMotion, now) : 'No motion yet'}
                                    </span>
                                </span>
                            )}
                        </Tag>
                    );
                })}
            </div>
        </div>
    );
}
