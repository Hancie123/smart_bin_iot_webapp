import { useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import Button from '../../../Components/ui/Button';
import { FormField, TextInput, Toggle } from '../../../Components/ui/Form';
import Modal from '../../../Components/ui/Modal';

export default function TruckFormModal({ open, truck, onClose }) {
    const form = useForm(blank(truck));

    useEffect(() => {
        if (open) {
            const values = blank(truck);
            // reset() would still see the previous defaults this render, so set the values directly.
            form.setDefaults(values);
            form.setData(values);
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, truck?.id]);

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: onClose };
        truck ? form.put(`/trucks/${truck.id}`, options) : form.post('/trucks', options);
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={truck ? `Edit ${truck.name}` : 'Add truck'}
            description={truck ? null : 'Assign it to a driver on the Drivers page.'}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" form="truck-form" loading={form.processing}>
                        {truck ? 'Save' : 'Add truck'}
                    </Button>
                </>
            }
        >
            <form id="truck-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
                <FormField label="Name" htmlFor="truck-name" error={form.errors.name}>
                    <TextInput id="truck-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} placeholder="e.g. Truck 3" required />
                </FormField>
                <FormField label="Number plate" htmlFor="truck-plate" error={form.errors.plate}>
                    <TextInput id="truck-plate" value={form.data.plate} onChange={(e) => form.setData('plate', e.target.value)} error={form.errors.plate} className="uppercase" required />
                </FormField>
                <div className="sm:col-span-2">
                    <Toggle
                        id="truck-active"
                        checked={form.data.active}
                        onChange={(on) => form.setData('active', on)}
                        label="In service"
                        description="Trucks out of service cannot be assigned or start shifts."
                    />
                </div>
            </form>
        </Modal>
    );
}

function blank(truck) {
    return { name: truck?.name ?? '', plate: truck?.plate ?? '', active: truck?.active ?? true };
}
