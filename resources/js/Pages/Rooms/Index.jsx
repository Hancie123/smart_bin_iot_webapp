import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import FloorPlan from '../../Components/FloorPlan';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card, { EmptyState } from '../../Components/ui/Card';
import AppLayout from '../../Layouts/AppLayout';
import RoomCard from './components/RoomCard';
import RoomFormModal from './components/RoomFormModal';

export default function Rooms({ rooms, unassigned, kinds }) {
    // null = closed, {} = new room, room = editing that room
    const [editing, setEditing] = useState(null);

    const remove = (room) => {
        if (confirm(`Delete "${room.name}"? Its sensors will become unassigned; their data is kept.`)) {
            router.delete(`/rooms/${room.id}`, { preserveScroll: true });
        }
    };

    return (
        <>
            <Head title="Rooms" />

            <PageHeader
                title="Rooms"
                subtitle="Name the rooms, mark bathrooms and bedrooms, place them on the floor plan, and assign sensors."
                actions={
                    <Button icon="plus" onClick={() => setEditing({})}>
                        Add room
                    </Button>
                }
            />

            <div className="space-y-4 sm:space-y-6">
                {unassigned.length > 0 && (
                    <div className="flex items-start gap-3 rounded-lg border border-[var(--status-warning)] bg-surface p-4 text-sm">
                        <Icon name="sensor" className="mt-0.5 size-5 shrink-0 text-ink-2" />
                        <p className="text-ink-2">
                            <span className="font-semibold text-ink">
                                {unassigned.length} sensor{unassigned.length === 1 ? '' : 's'} without a room:
                            </span>{' '}
                            {unassigned.map((s) => s.device_id).join(', ')}. Edit a room to add them, so charts show room names.
                        </p>
                    </div>
                )}

                {rooms.length === 0 ? (
                    <Card>
                        <EmptyState icon={<Icon name="home" className="size-6 text-muted" />} title="No rooms yet">
                            Add the rooms where sensors are installed, e.g. Bedroom, Bathroom, Kitchen.
                        </EmptyState>
                    </Card>
                ) : (
                    <>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {rooms.map((room) => (
                                <RoomCard key={room.id} room={room} onEdit={() => setEditing(room)} onDelete={() => remove(room)} />
                            ))}
                        </div>

                        <Card title="Floor plan layout" subtitle="Click a room to edit it. Dashed rooms have no position yet and are placed automatically.">
                            <FloorPlan rooms={rooms.map((r) => ({ ...r, occupied: false, lastMotion: null }))} onSelect={setEditing} showDetails={false} />
                        </Card>
                    </>
                )}
            </div>

            <RoomFormModal
                open={editing !== null}
                room={editing?.id ? editing : null}
                rooms={rooms}
                unassigned={unassigned}
                kinds={kinds}
                onClose={() => setEditing(null)}
            />
        </>
    );
}

Rooms.layout = (page) => <AppLayout>{page}</AppLayout>;
