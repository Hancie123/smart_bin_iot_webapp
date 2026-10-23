import { Head, Link, usePage } from '@inertiajs/react';
import { useMemo } from 'react';
import { timeAgo } from '../../Components/Dashboard/time';
import FloorPlan, { HEAT_LEGEND, HeatSwatch } from '../../Components/FloorPlan';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card, { EmptyState } from '../../Components/ui/Card';
import AppLayout from '../../Layouts/AppLayout';
import { useLive } from '../../live/LiveProvider';
import RoomStateList from './components/RoomStateList';

export default function FloorPlanPage({ rooms, unassigned }) {
    const { auth } = usePage().props;
    const { roomActivity, recent } = useLive();

    // Overlay live socket events on the last server snapshot so tiles react instantly.
    const live = useMemo(
        () =>
            rooms.map((room) => {
                const event = roomActivity[room.id];
                if (!event) return room;

                return event.kind === 'motion'
                    ? { ...room, occupied: event.occupancy, lastMotion: event.occupancy ? event.at : room.lastMotion }
                    : { ...room, temperature: event.temperature ?? room.temperature, humidity: event.humidity ?? room.humidity };
            }),
        [rooms, roomActivity],
    );

    return (
        <>
            <Head title="Floor plan" />

            <PageHeader
                title="Floor plan"
                subtitle="Each room shaded by how recently it saw movement."
                actions={auth.can.manage && <Button href="/rooms" variant="secondary" icon="edit">Edit layout</Button>}
            />

            {rooms.length === 0 ? (
                <Card>
                    <EmptyState title="No rooms yet">
                        {auth.can.manage ? (
                            <>
                                <Link href="/rooms" className="font-medium text-accent-soft-ink hover:underline">
                                    Create rooms
                                </Link>{' '}
                                and assign sensors to them to see the home here.
                            </>
                        ) : (
                            'An admin needs to create rooms and assign sensors first.'
                        )}
                    </EmptyState>
                </Card>
            ) : (
                <div className="space-y-4 sm:space-y-6">
                    <Card padded>
                        <FloorPlan rooms={live} />
                        <ul className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-xs text-ink-2" aria-label="Legend">
                            {HEAT_LEGEND.map(([level, label]) => (
                                <li key={level} className="flex items-center gap-1.5">
                                    <HeatSwatch level={level} />
                                    {label}
                                </li>
                            ))}
                            <li className="flex items-center gap-1.5 text-muted">Dashed tiles are auto-placed</li>
                        </ul>
                    </Card>

                    <div className="grid gap-4 sm:gap-6 xl:grid-cols-[2fr_1fr]">
                        <RoomStateList rooms={live} />

                        <Card title="Recent live events" subtitle="Since you opened the dashboard">
                            {recent.length === 0 ? (
                                <p className="text-sm text-muted">Waiting for sensor messages…</p>
                            ) : (
                                <ul className="space-y-2 text-sm">
                                    {recent.slice(0, 10).map((event, i) => (
                                        <li key={`${event.at}-${i}`} className="flex items-baseline justify-between gap-3">
                                            <span className="truncate text-ink">
                                                {event.location}{' '}
                                                <span className="text-ink-2">
                                                    {event.kind === 'motion'
                                                        ? event.occupancy
                                                            ? 'motion'
                                                            : 'clear'
                                                        : `${event.temperature ?? '–'}°C`}
                                                </span>
                                            </span>
                                            <span className="shrink-0 text-xs text-muted">{timeAgo(event.at)}</span>
                                        </li>
                                    ))}
                                </ul>
                            )}
                        </Card>
                    </div>

                    {unassigned.length > 0 && (
                        <p className="text-sm text-ink-2">
                            {unassigned.length} sensor{unassigned.length === 1 ? ' is' : 's are'} not in a room ({unassigned.map((s) => s.deviceId).join(', ')}).{' '}
                            {auth.can.manage && (
                                <Link href="/rooms" className="font-medium text-accent-soft-ink hover:underline">
                                    Assign them
                                </Link>
                            )}
                        </p>
                    )}
                </div>
            )}
        </>
    );
}

FloorPlanPage.layout = (page) => <AppLayout>{page}</AppLayout>;
