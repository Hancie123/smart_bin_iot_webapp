import { useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import Button from '../../../Components/ui/Button';
import { FormField, Select, TextInput } from '../../../Components/ui/Form';
import Modal from '../../../Components/ui/Modal';

export const ROLE_INFO = {
    admin: { label: 'Admin', description: 'Everything, including users, settings and the audit log.' },
    driver: { label: 'Driver', description: 'Sees their bins for today, marks them emptied, and acknowledges or resolves alerts.' },
    family: { label: 'Family member', description: 'Views monitoring and reports only.' },
};

export default function UserFormModal({ open, user, roles, zones, onClose }) {
    const form = useForm(blank(user));

    useEffect(() => {
        if (open) {
            form.setDefaults(blank(user));
            form.reset();
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, user?.id]);

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: onClose };
        user ? form.put(`/users/${user.id}`, options) : form.post('/users', options);
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={user ? `Edit ${user.name}` : 'Add user'}
            description={user ? null : 'Share the password with them securely; they can be given a new one here at any time.'}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" form="user-form" loading={form.processing}>
                        {user ? 'Save' : 'Create account'}
                    </Button>
                </>
            }
        >
            <form id="user-form" onSubmit={submit} className="space-y-4">
                <FormField label="Name" htmlFor="user-name" error={form.errors.name}>
                    <TextInput id="user-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} required />
                </FormField>
                <FormField label="Email" htmlFor="user-email" error={form.errors.email}>
                    <TextInput
                        id="user-email"
                        type="email"
                        autoComplete="off"
                        value={form.data.email}
                        onChange={(e) => form.setData('email', e.target.value)}
                        error={form.errors.email}
                        required
                    />
                </FormField>
                <FormField label="Role" htmlFor="user-role" hint={ROLE_INFO[form.data.role].description} error={form.errors.role}>
                    <Select id="user-role" value={form.data.role} onChange={(e) => form.setData('role', e.target.value)}>
                        {roles.map((role) => (
                            <option key={role} value={role}>
                                {ROLE_INFO[role].label}
                            </option>
                        ))}
                    </Select>
                </FormField>
                {form.data.role === 'driver' && (
                    <FormField label="Zone" htmlFor="user-zone" hint="The driver's Today screen shows this zone's bins. No zone means every bin." error={form.errors.zone_id}>
                        <Select id="user-zone" value={form.data.zone_id ?? ''} onChange={(e) => form.setData('zone_id', e.target.value || null)}>
                            <option value="">Every zone</option>
                            {zones.map((zone) => (
                                <option key={zone.id} value={zone.id}>
                                    {zone.name}
                                </option>
                            ))}
                        </Select>
                    </FormField>
                )}
                <FormField
                    label={user ? 'New password' : 'Password'}
                    htmlFor="user-password"
                    hint={user ? 'Leave blank to keep the current password. At least 10 characters.' : 'At least 10 characters.'}
                    error={form.errors.password}
                >
                    <TextInput
                        id="user-password"
                        type="password"
                        autoComplete="new-password"
                        value={form.data.password}
                        onChange={(e) => form.setData('password', e.target.value)}
                        error={form.errors.password}
                        required={!user}
                    />
                </FormField>
            </form>
        </Modal>
    );
}

function blank(user) {
    return { name: user?.name ?? '', email: user?.email ?? '', role: user?.role ?? 'driver', zone_id: user?.zoneId ?? null, password: '' };
}
