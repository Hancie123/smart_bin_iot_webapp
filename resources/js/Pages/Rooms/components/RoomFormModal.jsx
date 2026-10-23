import { useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import FloorPlan, { PLAN_COLS, PLAN_ROWS } from '../../../Components/FloorPlan';
import Button from '../../../Components/ui/Button';
import { FormField, Select, TextInput, Toggle } from '../../../Components/ui/Form';
import Modal from '../../../Components/ui/Modal';
import { KIND_LABELS } from './RoomCard';

const DEFAULT_PLAN = { x: 0, y: 0, w: 3, h: 2 };

/**
 * Create or edit a room: name, type, sensors, and its rectangle on the floor plan grid.
 */
export default function RoomFormModal({ open, room, rooms, unassigned, kinds, onClose }) {
    const form = useForm(blank(room));

    useEffect(() => {
        if (open) {
            form.setDefaults(blank(room));
            form.reset();
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, room?.id]);

    const sensors = [...(room?.sensors ?? []), ...unassigned];
    const placed = form.data.plan !== null;

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: onClose };
        room ? form.put(`/rooms/${room.id}`, options) : form.post('/rooms', options);
    };

    const setPlan = (key, value) => form.setData('plan', { ...form.data.plan, [key]: Number(value) });
    const toggleSensor = (id) =>
        form.setData('sensor_ids', form.data.sensor_ids.includes(id) ? form.data.sensor_ids.filter((x) => x !== id) : [...form.data.sensor_ids, id]);

    // Preview: the other rooms as they are, this room with the unsaved position.
    const preview = [
        ...rooms.filter((r) => r.id !== room?.id),
        { id: room?.id ?? 'new', name: form.data.name || 'New room', kind: form.data.kind, plan: form.data.plan },
    ].map((r) => ({ ...r, occupied: false, lastMotion: null }));

    return (
        <Modal
            open={open}
            onClose={onClose}
            size="lg"
            title={room ? `Edit ${room.name}` : 'Add room'}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" form="room-form" loading={form.processing}>
                        {room ? 'Save room' : 'Create room'}
                    </Button>
                </>
            }
        >
            <form id="room-form" onSubmit={submit} className="space-y-5">
                <div className="grid gap-4 sm:grid-cols-2">
                    <FormField label="Name" htmlFor="room-name" error={form.errors.name}>
                        <TextInput
                            id="room-name"
                            value={form.data.name}
                            onChange={(e) => form.setData('name', e.target.value)}
                            placeholder="e.g. Bedroom"
                            error={form.errors.name}
                            required
                        />
                    </FormField>
                    <FormField label="Type" htmlFor="room-kind" hint="Bathrooms are used to count night-time visits." error={form.errors.kind}>
                        <Select id="room-kind" value={form.data.kind} onChange={(e) => form.setData('kind', e.target.value)}>
                            {kinds.map((k) => (
                                <option key={k} value={k}>
                                    {KIND_LABELS[k]}
                                </option>
                            ))}
                        </Select>
                    </FormField>
                </div>

                <fieldset>
                    <legend className="mb-1.5 text-sm font-medium text-ink">Sensors in this room</legend>
                    {sensors.length === 0 ? (
                        <p className="text-sm text-muted">All sensors are assigned to other rooms.</p>
                    ) : (
                        <div className="grid gap-2 sm:grid-cols-2">
                            {sensors.map((s) => (
                                <label key={s.id} className="flex cursor-pointer items-center gap-2.5 rounded-md border border-hairline px-3 py-2 text-sm hover:bg-wash">
                                    <input
                                        type="checkbox"
                                        checked={form.data.sensor_ids.includes(s.id)}
                                        onChange={() => toggleSensor(s.id)}
                                        className="size-4 accent-[var(--accent)]"
                                    />
                                    <span className="truncate text-ink">{s.device_id}</span>
                                    <span className="ml-auto shrink-0 text-xs text-muted">{s.type === 'environment' ? 'Temp' : 'Motion'}</span>
                                </label>
                            ))}
                        </div>
                    )}
                </fieldset>

                <fieldset className="space-y-3">
                    <Toggle
                        id="room-placed"
                        checked={placed}
                        onChange={(on) => form.setData('plan', on ? (room?.plan ?? DEFAULT_PLAN) : null)}
                        label="Place on the floor plan"
                        description={`Position on a ${PLAN_COLS} × ${PLAN_ROWS} grid. Off = placed automatically.`}
                    />

                    {placed && (
                        <>
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                {[
                                    ['x', 'Left', 0, PLAN_COLS - 1],
                                    ['y', 'Top', 0, PLAN_ROWS - 1],
                                    ['w', 'Width', 1, PLAN_COLS],
                                    ['h', 'Height', 1, PLAN_ROWS],
                                ].map(([key, label, min, max]) => (
                                    <FormField key={key} label={label} htmlFor={`plan-${key}`} error={form.errors[`plan.${key}`]}>
                                        <TextInput
                                            id={`plan-${key}`}
                                            type="number"
                                            min={min}
                                            max={max}
                                            value={form.data.plan[key]}
                                            onChange={(e) => setPlan(key, e.target.value)}
                                        />
                                    </FormField>
                                ))}
                            </div>
                            <FloorPlan rooms={preview} highlight={room?.id ?? 'new'} showDetails={false} />
                        </>
                    )}
                </fieldset>
            </form>
        </Modal>
    );
}

function blank(room) {
    return {
        name: room?.name ?? '',
        kind: room?.kind ?? 'other',
        plan: room?.plan ?? null,
        sensor_ids: room?.sensors?.map((s) => s.id) ?? [],
    };
}
