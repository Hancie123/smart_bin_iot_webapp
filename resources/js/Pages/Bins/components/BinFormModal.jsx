import { useForm } from '@inertiajs/react';
import { Suspense, lazy, useEffect, useState } from 'react';
import { WASTE_TYPES } from '../../../Components/Bins/status';
import Button from '../../../Components/ui/Button';
import { FormField, Select, TextInput } from '../../../Components/ui/Form';
import Modal from '../../../Components/ui/Modal';

// The map library is large, so it loads only when someone opens the map.
const LocationPicker = lazy(() => import('../../../Components/Bins/LocationPicker'));

export default function BinFormModal({ open, bin, initialCode = '', zones = [], devices = [], onClose }) {
    const form = useForm(blank(bin, initialCode));
    const [picking, setPicking] = useState(false);

    useEffect(() => {
        if (open) {
            setPicking(false);
            const values = blank(bin, initialCode);
            // reset() would still see the previous defaults this render, so set the values directly.
            form.setDefaults(values);
            form.setData(values);
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, bin?.id, initialCode]);

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: onClose };
        bin ? form.put(`/bins/${bin.id}`, options) : form.post('/bins', options);
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            size="lg"
            title={bin ? `Edit ${bin.name}` : 'Add bin'}
            description={bin ? null : 'Readings are only saved for bins added here. Devices reporting under an unknown code are listed on this page to add.'}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" form="bin-form" loading={form.processing}>
                        {bin ? 'Save' : 'Add bin'}
                    </Button>
                </>
            }
        >
            <form id="bin-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
                <FormField label="Name" htmlFor="bin-name" error={form.errors.name}>
                    <TextInput id="bin-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} placeholder="e.g. Market Street" required />
                </FormField>
                <FormField label="Device code" htmlFor="bin-code" error={form.errors.code}>
                    <TextInput id="bin-code" value={form.data.code} onChange={(e) => form.setData('code', e.target.value)} error={form.errors.code} placeholder="BIN-001" className="font-mono" required />
                </FormField>
                <FormField label="Waste type" htmlFor="bin-type" error={form.errors.waste_type}>
                    <Select id="bin-type" value={form.data.waste_type} onChange={(e) => form.setData('waste_type', e.target.value)}>
                        {Object.entries(WASTE_TYPES).map(([value, info]) => (
                            <option key={value} value={value}>
                                {info.label}
                            </option>
                        ))}
                    </Select>
                </FormField>
                <FormField label="Zone" htmlFor="bin-zone" error={form.errors.zone_id}>
                    <Select id="bin-zone" value={form.data.zone_id ?? ''} onChange={(e) => form.setData('zone_id', e.target.value || null)}>
                        <option value="">No zone</option>
                        {zones.map((zone) => (
                            <option key={zone.id} value={zone.id}>
                                {zone.name}
                            </option>
                        ))}
                    </Select>
                </FormField>
                <DevicePicker devices={devices} bin={bin} value={form.data.device_id} onChange={(id) => form.setData('device_id', id)} error={form.errors.device_id} />
                <FormField label="Address" htmlFor="bin-address" error={form.errors.address} className="sm:col-span-2">
                    <TextInput id="bin-address" value={form.data.address} onChange={(e) => form.setData('address', e.target.value)} error={form.errors.address} placeholder="Optional" />
                </FormField>
                <FormField label="Bin depth (cm)" htmlFor="bin-depth" error={form.errors.depth_cm} className="sm:col-span-2">
                    <TextInput id="bin-depth" type="number" min="10" max="500" value={form.data.depth_cm} onChange={(e) => form.setData('depth_cm', e.target.value)} error={form.errors.depth_cm} required />
                </FormField>
                <div className="grid gap-4 sm:col-span-2 sm:grid-cols-[1fr_1fr_auto] sm:items-start">
                    <FormField label="Latitude" htmlFor="bin-latitude" error={form.errors.latitude}>
                        <TextInput id="bin-latitude" type="number" step="any" value={form.data.latitude} onChange={(e) => form.setData('latitude', e.target.value)} error={form.errors.latitude} placeholder="Set by GPS" />
                    </FormField>
                    <FormField label="Longitude" htmlFor="bin-longitude" error={form.errors.longitude}>
                        <TextInput id="bin-longitude" type="number" step="any" value={form.data.longitude} onChange={(e) => form.setData('longitude', e.target.value)} error={form.errors.longitude} placeholder="Set by GPS" />
                    </FormField>
                    <div className="sm:pt-6">
                        <Button type="button" variant={picking ? 'primary' : 'secondary'} icon="map" onClick={() => setPicking((p) => !p)} aria-expanded={picking} className="w-full">
                            {picking ? 'Hide map' : 'Pick on map'}
                        </Button>
                    </div>
                </div>
                {picking && (
                    <div className="sm:col-span-2">
                        <Suspense fallback={<div className="h-80 animate-pulse rounded-md bg-wash sm:h-96" />}>
                            <LocationPicker
                                latitude={form.data.latitude}
                                longitude={form.data.longitude}
                                onChange={(latitude, longitude) => form.setData((data) => ({ ...data, latitude, longitude }))}
                            />
                        </Suspense>
                    </div>
                )}
            </form>
        </Modal>
    );
}

const DEVICE_STATUS = { online: 'online', offline: 'offline', never: 'never connected' };

/**
 * Which sensor device reports for this bin. Self-registered devices show up here as soon as
 * they first start; picking one that serves another bin moves it here.
 */
function DevicePicker({ devices, bin, value, onChange, error }) {
    const chosen = devices.find((d) => d.id === value);
    const movesFrom = chosen && chosen.binId && chosen.binId !== bin?.id ? chosen.binName : null;
    const free = devices.filter((d) => !d.binId || d.binId === bin?.id);
    const taken = devices.filter((d) => d.binId && d.binId !== bin?.id);
    const label = (d) => `${d.name ?? `Device ${d.id}`}${d.model ? ` · ${d.model}` : ''} (${DEVICE_STATUS[d.status] ?? d.status})`;

    return (
        <FormField
            label="Device"
            htmlFor="bin-device"
            error={error}
            className="sm:col-span-2"
            hint={
                movesFrom
                    ? `This moves it from ${movesFrom}, which is left without a device.`
                    : devices.length === 0
                      ? 'No devices yet. Power on a sensor device with the enrollment key and it appears here.'
                      : 'Readings from this device are saved to this bin from its next message.'
            }
        >
            <Select id="bin-device" value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
                <option value="">No device</option>
                {free.length > 0 && (
                    <optgroup label="Available">
                        {free.map((d) => (
                            <option key={d.id} value={d.id}>
                                {label(d)}
                            </option>
                        ))}
                    </optgroup>
                )}
                {taken.length > 0 && (
                    <optgroup label="In another bin (moves it here)">
                        {taken.map((d) => (
                            <option key={d.id} value={d.id}>
                                {label(d)} · {d.binName}
                            </option>
                        ))}
                    </optgroup>
                )}
            </Select>
        </FormField>
    );
}

function blank(bin, initialCode = '') {
    return {
        name: bin?.name ?? '',
        code: bin?.code ?? initialCode,
        waste_type: bin?.wasteType ?? 'general',
        zone_id: bin?.zoneId ?? null,
        address: bin?.address ?? '',
        depth_cm: bin?.depthCm ?? 100,
        latitude: bin?.latitude ?? '',
        longitude: bin?.longitude ?? '',
        device_id: bin?.device?.id ?? null,
    };
}
