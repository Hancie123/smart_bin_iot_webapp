import { useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import Button from '../../../Components/ui/Button';
import { FormField, PasswordInput, Toggle } from '../../../Components/ui/Form';
import Modal from '../../../Components/ui/Modal';

/**
 * Give a driver a new password for the driver app, and optionally end their app sessions.
 */
export default function ResetPasswordModal({ driver, onClose }) {
    const form = useForm({ password: '', sign_out: true });

    useEffect(() => {
        if (driver) {
            form.setData({ password: '', sign_out: true });
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [driver?.id]);

    const submit = (e) => {
        e.preventDefault();
        form.post(`/drivers/${driver.id}/password`, { preserveScroll: true, onSuccess: onClose });
    };

    return (
        <Modal
            open={driver !== null}
            onClose={onClose}
            title={driver ? `Reset ${driver.name}'s password` : ''}
            description="Share the new password with the driver securely."
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" form="reset-password-form" loading={form.processing}>
                        Reset password
                    </Button>
                </>
            }
        >
            <form id="reset-password-form" onSubmit={submit} className="space-y-5">
                <FormField label="New password" htmlFor="reset-password" hint="At least 10 characters." error={form.errors.password}>
                    <PasswordInput
                        id="reset-password"
                        autoComplete="new-password"
                        value={form.data.password}
                        onChange={(e) => form.setData('password', e.target.value)}
                        error={form.errors.password}
                        required
                    />
                </FormField>
                <Toggle
                    id="reset-sign-out"
                    checked={form.data.sign_out}
                    onChange={(checked) => form.setData('sign_out', checked)}
                    label="Sign out of the driver app"
                    description="Ends the app on every phone they are signed in on. They sign in again with the new password."
                />
            </form>
        </Modal>
    );
}
