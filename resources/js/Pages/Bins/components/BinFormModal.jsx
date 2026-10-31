import { useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import Button from '../../../Components/ui/Button';
import { WASTE_TYPES } from '../../../Components/Bins/status';
import { FormField, Select, TextInput } from '../../../Components/ui/Form';
import Modal from '../../../Components/ui/Modal';

export default function BinFormModal({ open, bin, initialCode = '', zones = [], onClose }) {
    const form = useForm(blank(bin, initialCode));

    useEffect(() => {
        if (open) {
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
                <FormField label="Device code" htmlFor="bin-code" hint={`Publishes to smart_bin/bin/${form.data.code || '<code>'}`} error={form.errors.code}>
                    <TextInput id="bin-code" value={form.data.code} onChange={(e) => form.setData('code', e.target.value)} error={form.errors.code} placeholder="BIN-001" className="font-mono" required />
                </FormField>
                <FormField label="Waste type" htmlFor="bin-type" hint="Organic bins use their own odour thresholds." error={form.errors.waste_type}>
                    <Select id="bin-type" value={form.data.waste_type} onChange={(e) => form.setData('waste_type', e.target.value)}>
                        {Object.entries(WASTE_TYPES).map(([value, info]) => (
                            <option key={value} value={value}>
                                {info.label}
                            </option>
                        ))}
                    </Select>
                </FormField>
                <FormField label="Zone" htmlFor="bin-zone" hint={zones.length ? null : 'Add zones under Manage → Zones.'} error={form.errors.zone_id}>
                    <Select id="bin-zone" value={form.data.zone_id ?? ''} onChange={(e) => form.setData('zone_id', e.target.value || null)}>
                        <option value="">No zone</option>
                        {zones.map((zone) => (
                            <option key={zone.id} value={zone.id}>
                                {zone.name}
                            </option>
                        ))}
                    </Select>
                </FormField>
                <FormField label="Address" htmlFor="bin-address" error={form.errors.address} className="sm:col-span-2">
                    <TextInput id="bin-address" value={form.data.address} onChange={(e) => form.setData('address', e.target.value)} error={form.errors.address} placeholder="Optional" />
                </FormField>
                <FormField
                    label="Bin depth (cm)"
                    htmlFor="bin-depth"
                    hint="From the ultrasonic sensor to the bottom of the empty bin. Fill % is worked out from this."
                    error={form.errors.depth_cm}
                    className="sm:col-span-2"
                >
                    <TextInput id="bin-depth" type="number" min="10" max="500" value={form.data.depth_cm} onChange={(e) => form.setData('depth_cm', e.target.value)} error={form.errors.depth_cm} required />
                </FormField>
                <FormField label="Latitude" htmlFor="bin-latitude" error={form.errors.latitude}>
                    <TextInput id="bin-latitude" type="number" step="any" value={form.data.latitude} onChange={(e) => form.setData('latitude', e.target.value)} error={form.errors.latitude} placeholder="Set by GPS" />
                </FormField>
                <FormField label="Longitude" htmlFor="bin-longitude" error={form.errors.longitude}>
                    <TextInput id="bin-longitude" type="number" step="any" value={form.data.longitude} onChange={(e) => form.setData('longitude', e.target.value)} error={form.errors.longitude} placeholder="Set by GPS" />
                </FormField>
                <p className="-mt-2 text-xs text-muted sm:col-span-2">The bin&apos;s GPS updates its location on every message. Enter one by hand only for bins without GPS.</p>
            </form>
        </Modal>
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
    };
}
