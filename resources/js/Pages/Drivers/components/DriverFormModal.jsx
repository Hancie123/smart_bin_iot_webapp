import { useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import Button from '../../../Components/ui/Button';
import { FormField, Select, PasswordInput, TextInput } from '../../../Components/ui/Form';
import Modal from '../../../Components/ui/Modal';

export default function DriverFormModal({ open, driver, zones, trucks, onClose }) {
    const form = useForm(blank(driver));

    useEffect(() => {
        if (open) {
            const values = blank(driver);
            // reset() would still see the previous defaults this render, so set the values directly.
            form.setDefaults(values);
            form.setData(values);
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, driver?.id]);

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: onClose };
        driver ? form.put(`/drivers/${driver.id}`, options) : form.post('/drivers', options);
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={driver ? `Edit ${driver.name}` : 'Add driver'}
            description={driver ? null : 'The driver signs in to the driver app with this email and password.'}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" form="driver-form" loading={form.processing}>
                        {driver ? 'Save' : 'Create driver'}
                    </Button>
                </>
            }
        >
            <form id="driver-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
                <FormField label="Name" htmlFor="driver-name" error={form.errors.name}>
                    <TextInput id="driver-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} required />
                </FormField>
                <FormField label="Phone" htmlFor="driver-phone" error={form.errors.phone}>
                    <TextInput id="driver-phone" type="tel" value={form.data.phone} onChange={(e) => form.setData('phone', e.target.value)} error={form.errors.phone} placeholder="Optional" />
                </FormField>
                <FormField label="Email" htmlFor="driver-email" error={form.errors.email} className="sm:col-span-2">
                    <TextInput
                        id="driver-email"
                        type="email"
                        autoComplete="off"
                        value={form.data.email}
                        onChange={(e) => form.setData('email', e.target.value)}
                        error={form.errors.email}
                        required
                    />
                </FormField>
                <FormField label="Zone" htmlFor="driver-zone" hint="The bins on their round. No zone means every bin." error={form.errors.zone_id}>
                    <Select id="driver-zone" value={form.data.zone_id ?? ''} onChange={(e) => form.setData('zone_id', e.target.value || null)}>
                        <option value="">Every zone</option>
                        {zones.map((zone) => (
                            <option key={zone.id} value={zone.id}>
                                {zone.name}
                            </option>
                        ))}
                    </Select>
                </FormField>
                <FormField label="Truck" htmlFor="driver-truck" hint="Only free, in-service trucks are listed. Unassign a truck from its driver to free it." error={form.errors.truck_id}>
                    <Select id="driver-truck" value={form.data.truck_id ?? ''} onChange={(e) => form.setData('truck_id', e.target.value ? Number(e.target.value) : null)}>
                        <option value="">No truck</option>
                        {trucks
                            .filter((truck) => (truck.active && !truck.driverId) || truck.id === driver?.truckId)
                            .map((truck) => (
                                <option key={truck.id} value={truck.id}>
                                    {truck.name} · {truck.plate}
                                </option>
                            ))}
                    </Select>
                </FormField>
                {!driver && (
                    <FormField
                        label="Password"
                        htmlFor="driver-password"
                        hint="At least 10 characters. Share it with the driver securely."
                        error={form.errors.password}
                        className="sm:col-span-2"
                    >
                        <PasswordInput
                            id="driver-password"
                            autoComplete="new-password"
                            value={form.data.password}
                            onChange={(e) => form.setData('password', e.target.value)}
                            error={form.errors.password}
                            required
                        />
                    </FormField>
                )}
            </form>
        </Modal>
    );
}

function blank(driver) {
    return {
        name: driver?.name ?? '',
        email: driver?.email ?? '',
        phone: driver?.phone ?? '',
        zone_id: driver?.zoneId ?? null,
        truck_id: driver?.truckId ?? null,
        ...(driver ? {} : { password: '' }),
    };
}
