import { Head, router, useForm } from '@inertiajs/react';
import { useState } from 'react';
import { formatHour } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import { EmailListInput, FormField, Select, TextInput, Toggle } from '../../Components/ui/Form';
import AppLayout from '../../Layouts/AppLayout';
import NumberField from './components/NumberField';
import SettingsSection from './components/SettingsSection';

const HOURS = Array.from({ length: 24 }, (_, h) => h);

export default function Settings({ values, timezones }) {
    const form = useForm({ ...values, telegram_bot_token: '', telegram_clear: false });
    const [testing, setTesting] = useState(false);
    const { data, setData, errors } = form;

    const submit = (e) => {
        e.preventDefault();
        form.put('/settings', { preserveScroll: true, onSuccess: () => form.setData('telegram_bot_token', '') });
    };

    const sendTest = () => {
        setTesting(true);
        router.post('/settings/test-notification', {}, { preserveScroll: true, onFinish: () => setTesting(false) });
    };

    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;

    return (
        <>
            <Head title="Settings" />

            <PageHeader title="Settings" subtitle="Thresholds, notifications and data handling for this home." />

            <form onSubmit={submit} className="space-y-4 pb-20 sm:space-y-6">
                <SettingsSection title="Time and night hours" description="Used for night-time analysis, the routine baseline and the daily report.">
                    <FormField
                        label="Timezone"
                        htmlFor="timezone"
                        hint={data.timezone !== browserTz ? `Your browser is in ${browserTz}.` : 'Matches this browser.'}
                        error={errors.timezone}
                        className="sm:col-span-2"
                    >
                        <Select id="timezone" value={data.timezone} onChange={(e) => setData('timezone', e.target.value)}>
                            {timezones.map((tz) => (
                                <option key={tz} value={tz}>
                                    {tz}
                                </option>
                            ))}
                        </Select>
                    </FormField>
                    <FormField label="Night starts" htmlFor="night_start" error={errors.night_start}>
                        <Select id="night_start" value={data.night_start} onChange={(e) => setData('night_start', Number(e.target.value))}>
                            {HOURS.map((h) => (
                                <option key={h} value={h}>
                                    {formatHour(h)}
                                </option>
                            ))}
                        </Select>
                    </FormField>
                    <FormField label="Night ends" htmlFor="night_end" error={errors.night_end}>
                        <Select id="night_end" value={data.night_end} onChange={(e) => setData('night_end', Number(e.target.value))}>
                            {HOURS.map((h) => (
                                <option key={h} value={h}>
                                    {formatHour(h)}
                                </option>
                            ))}
                        </Select>
                    </FormField>
                </SettingsSection>

                <SettingsSection title="Alert thresholds" description="When CareLink raises an alert. Rules are checked every minute.">
                    <NumberField form={form} name="inactivity_hours" label="No movement for" unit="hours" hint="Daytime only." />
                    <NumberField form={form} name="low_activity_percent" label="Less active than usual below" unit="% of typical" />
                    <NumberField form={form} name="cold_threshold" label="Cold room below" unit="°C" step="0.5" />
                    <NumberField form={form} name="cold_minutes" label="…for at least" unit="minutes" />
                    <NumberField form={form} name="low_battery" label="Low battery at" unit="% or less" />
                    <NumberField form={form} name="listener_offline_minutes" label="Collector stopped after" unit="minutes silent" />
                    <NumberField form={form} name="offline_motion_minutes" label="Motion sensor offline after" unit="minutes" hint="Zigbee sensors can be quiet for long spells." />
                    <NumberField form={form} name="offline_environment_minutes" label="Temperature sensor offline after" unit="minutes" />
                    <div className="sm:col-span-2">
                        <Toggle
                            id="night_motion_alerts"
                            checked={data.night_motion_alerts}
                            onChange={(on) => setData('night_motion_alerts', on)}
                            label="Night-time activity alerts"
                            description="An info alert each night with get-ups and bathroom visits."
                        />
                    </div>
                </SettingsSection>

                <SettingsSection
                    title="Notifications"
                    description="Where alerts are sent. Desktop alerts can also be enabled per browser from the account menu."
                    actions={
                        <Button size="sm" variant="secondary" icon="send" loading={testing} onClick={sendTest}>
                            Send test
                        </Button>
                    }
                >
                    <FormField label="Notify for" htmlFor="notify_min_severity" hint="Lower-severity alerts stay in the app only." error={errors.notify_min_severity}>
                        <Select id="notify_min_severity" value={data.notify_min_severity} onChange={(e) => setData('notify_min_severity', e.target.value)}>
                            <option value="critical">Critical only</option>
                            <option value="warning">Warning and critical</option>
                            <option value="info">Everything, including info</option>
                        </Select>
                    </FormField>
                    <FormField label="Email recipients" htmlFor="notify_emails" hint="Separate addresses with commas." error={errors.notify_emails || firstError(errors, 'notify_emails.')}>
                        <EmailListInput id="notify_emails" value={data.notify_emails} onChange={(v) => setData('notify_emails', v)} />
                    </FormField>
                    <FormField
                        label="Telegram bot token"
                        htmlFor="telegram_bot_token"
                        hint={values.telegram_configured ? 'A token is saved. Leave blank to keep it.' : 'Create a bot with @BotFather.'}
                        error={errors.telegram_bot_token}
                    >
                        <TextInput
                            id="telegram_bot_token"
                            type="password"
                            autoComplete="off"
                            value={data.telegram_bot_token}
                            onChange={(e) => setData('telegram_bot_token', e.target.value)}
                            placeholder={values.telegram_configured ? '••••••••••' : '123456:ABC-DEF…'}
                        />
                        {values.telegram_configured && (
                            <label className="mt-2 flex items-center gap-2 text-xs text-ink-2">
                                <input type="checkbox" checked={data.telegram_clear} onChange={(e) => setData('telegram_clear', e.target.checked)} className="accent-[var(--accent)]" />
                                Remove the saved token
                            </label>
                        )}
                    </FormField>
                    <FormField label="Telegram chat ID" htmlFor="telegram_chat_id" hint="The person or group the bot messages." error={errors.telegram_chat_id}>
                        <TextInput id="telegram_chat_id" value={data.telegram_chat_id ?? ''} onChange={(e) => setData('telegram_chat_id', e.target.value)} />
                    </FormField>
                </SettingsSection>

                <SettingsSection title="Daily summary" description="A morning report of the previous day and night, by email and Telegram.">
                    <div className="sm:col-span-2">
                        <Toggle
                            id="daily_report_enabled"
                            checked={data.daily_report_enabled}
                            onChange={(on) => setData('daily_report_enabled', on)}
                            label="Send the daily summary"
                            description="Requires the scheduler (php artisan schedule:work) to be running."
                        />
                    </div>
                    <FormField label="Send at" htmlFor="daily_report_time" error={errors.daily_report_time}>
                        <TextInput id="daily_report_time" type="time" value={data.daily_report_time} onChange={(e) => setData('daily_report_time', e.target.value)} />
                    </FormField>
                    <FormField label="Email recipients" htmlFor="daily_report_emails" error={errors.daily_report_emails || firstError(errors, 'daily_report_emails.')}>
                        <EmailListInput id="daily_report_emails" value={data.daily_report_emails} onChange={(v) => setData('daily_report_emails', v)} />
                    </FormField>
                </SettingsSection>

                <SettingsSection title="Data retention" description="Older sensor readings, resolved alerts and audit entries are deleted nightly at 03:30.">
                    <NumberField form={form} name="retention_days" label="Keep data for" unit="days" hint="0 keeps everything. Export your data before lowering this." />
                </SettingsSection>

                <div className="fixed inset-x-0 bottom-0 z-10 border-t border-hairline bg-surface/95 backdrop-blur lg:left-64">
                    <div className="mx-auto flex max-w-7xl items-center justify-end gap-3 px-4 py-3 sm:px-6 lg:px-8">
                        {form.isDirty && <span className="text-xs text-muted">Unsaved changes</span>}
                        <Button type="submit" loading={form.processing} disabled={!form.isDirty}>
                            Save settings
                        </Button>
                    </div>
                </div>
            </form>
        </>
    );
}

Settings.layout = (page) => <AppLayout>{page}</AppLayout>;

function firstError(errors, prefix) {
    return Object.entries(errors).find(([key]) => key.startsWith(prefix))?.[1];
}
