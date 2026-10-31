import { Head, router, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import { EmptyState } from '../../Components/ui/Card';
import { EmailListInput, FormField, TextInput } from '../../Components/ui/Form';
import Modal from '../../Components/ui/Modal';
import AppLayout from '../../Layouts/AppLayout';

/**
 * Areas bins are grouped into. Each zone's alerts also go to its own team, and drivers are
 * assigned a zone to collect.
 */
export default function Zones({ zones, unzonedBins }) {
    const [editing, setEditing] = useState(null);

    const remove = (zone) => {
        if (confirm(`Delete ${zone.name}? Its bins and drivers are kept, without a zone.`)) {
            router.delete(`/zones/${zone.id}`, { preserveScroll: true });
        }
    };

    return (
        <>
            <Head title="Zones" />

            <PageHeader
                title="Zones"
                actions={
                    <Button icon="plus" onClick={() => setEditing({})}>
                        Add zone
                    </Button>
                }
            />

            <div className="space-y-4">
                <p className="text-sm text-ink-2">
                    Group bins by area to filter them, plan routes per area, compare areas in the daily summary, and send each area&apos;s alerts to its own team. The
                    recipients in Settings still hear about every alert.
                    {unzonedBins > 0 && ` ${unzonedBins} bin${unzonedBins === 1 ? ' is' : 's are'} not in a zone yet.`}
                </p>

                {zones.length === 0 ? (
                    <EmptyState icon={<Icon name="map" className="size-6 text-muted" />} title="No zones yet">
                        Add one, such as Ward 5, Market area or Campus, then pick it on each bin.
                    </EmptyState>
                ) : (
                    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                        {zones.map((zone) => (
                            <li key={zone.id} className="rounded-md border border-hairline bg-surface p-4">
                                <div className="flex items-start justify-between gap-2">
                                    <div>
                                        <p className="font-semibold text-ink">{zone.name}</p>
                                        <p className="mt-0.5 text-xs text-ink-2">
                                            {zone.binsCount} bin{zone.binsCount === 1 ? '' : 's'} · {zone.driversCount} driver{zone.driversCount === 1 ? '' : 's'}
                                        </p>
                                    </div>
                                    <div className="flex gap-1">
                                        <button
                                            type="button"
                                            onClick={() => setEditing(zone)}
                                            className="grid size-8 place-items-center rounded-md text-muted hover:bg-wash hover:text-ink"
                                            aria-label={`Edit ${zone.name}`}
                                        >
                                            <Icon name="edit" className="size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => remove(zone)}
                                            className="grid size-8 place-items-center rounded-md text-muted hover:bg-[var(--danger-soft)] hover:text-[var(--danger-ink)]"
                                            aria-label={`Delete ${zone.name}`}
                                        >
                                            <Icon name="trash" className="size-4" />
                                        </button>
                                    </div>
                                </div>
                                <dl className="mt-3 space-y-1.5 text-xs">
                                    <div className="flex gap-2">
                                        <dt className="w-16 shrink-0 text-muted">Email</dt>
                                        <dd className="min-w-0 truncate text-ink-2">{zone.notifyEmails.length ? zone.notifyEmails.join(', ') : '—'}</dd>
                                    </div>
                                    <div className="flex gap-2">
                                        <dt className="w-16 shrink-0 text-muted">Telegram</dt>
                                        <dd className="text-ink-2">{zone.telegramChatId ?? '—'}</dd>
                                    </div>
                                </dl>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <ZoneFormModal open={editing !== null} zone={editing?.id ? editing : null} onClose={() => setEditing(null)} />
        </>
    );
}

Zones.layout = (page) => <AppLayout>{page}</AppLayout>;

function ZoneFormModal({ open, zone, onClose }) {
    const form = useForm(blank(zone));

    useEffect(() => {
        if (open) {
            const values = blank(zone);
            // reset() would still see the previous defaults this render, so set the values directly.
            form.setDefaults(values);
            form.setData(values);
            form.clearErrors();
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [open, zone?.id]);

    const submit = (e) => {
        e.preventDefault();
        const options = { preserveScroll: true, onSuccess: onClose };
        zone ? form.put(`/zones/${zone.id}`, options) : form.post('/zones', options);
    };

    const emailError = form.errors.notify_emails || Object.entries(form.errors).find(([key]) => key.startsWith('notify_emails.'))?.[1];

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={zone ? `Edit ${zone.name}` : 'Add zone'}
            footer={
                <>
                    <Button variant="secondary" onClick={onClose}>
                        Cancel
                    </Button>
                    <Button type="submit" form="zone-form" loading={form.processing}>
                        {zone ? 'Save' : 'Add zone'}
                    </Button>
                </>
            }
        >
            <form id="zone-form" onSubmit={submit} className="space-y-4">
                <FormField label="Name" htmlFor="zone-name" error={form.errors.name}>
                    <TextInput id="zone-name" value={form.data.name} onChange={(e) => form.setData('name', e.target.value)} error={form.errors.name} placeholder="e.g. Ward 5" required />
                </FormField>
                <FormField label="Team email" htmlFor="zone-emails" hint="This zone's alerts go here too. Separate addresses with commas." error={emailError}>
                    <EmailListInput id="zone-emails" value={form.data.notify_emails} onChange={(v) => form.setData('notify_emails', v)} error={emailError} />
                </FormField>
                <FormField label="Team Telegram chat ID" htmlFor="zone-telegram" hint="Uses the bot set up in Settings." error={form.errors.telegram_chat_id}>
                    <TextInput id="zone-telegram" value={form.data.telegram_chat_id} onChange={(e) => form.setData('telegram_chat_id', e.target.value)} error={form.errors.telegram_chat_id} />
                </FormField>
            </form>
        </Modal>
    );
}

function blank(zone) {
    return { name: zone?.name ?? '', notify_emails: zone?.notifyEmails ?? [], telegram_chat_id: zone?.telegramChatId ?? '' };
}
