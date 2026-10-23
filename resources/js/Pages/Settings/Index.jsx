import { Head, router, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import { formatHour } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import { EmailListInput, FormField, Select, TextInput, Toggle } from '../../Components/ui/Form';
import AppLayout from '../../Layouts/AppLayout';
import NumberField from './components/NumberField';
import SettingsSection from './components/SettingsSection';

const HOURS = Array.from({ length: 24 }, (_, h) => h);

const SECTIONS = [
    {
        id: 'time',
        label: 'Time & night hours',
        icon: 'clock',
        description: 'Used for night-time analysis, the routine baseline and the daily report.',
        fields: ['timezone', 'night_start', 'night_end'],
    },
    {
        id: 'alerts',
        label: 'Alert thresholds',
        icon: 'bell',
        description: 'When CareLink raises an alert. Rules are checked every minute.',
        fields: [
            'inactivity_hours',
            'low_activity_percent',
            'cold_threshold',
            'cold_minutes',
            'low_battery',
            'listener_offline_minutes',
            'offline_motion_minutes',
            'offline_environment_minutes',
            'night_motion_alerts',
        ],
    },
    {
        id: 'notifications',
        label: 'Notifications',
        icon: 'send',
        description: 'Where alerts are sent. Desktop alerts can also be enabled per browser from the account menu.',
        fields: ['notify_min_severity', 'notify_emails', 'telegram_bot_token', 'telegram_chat_id'],
    },
    {
        id: 'daily-summary',
        label: 'Daily summary',
        icon: 'report',
        description: 'A morning report of the previous day and night, by email and Telegram.',
        fields: ['daily_report_enabled', 'daily_report_time', 'daily_report_emails'],
    },
    {
        id: 'retention',
        label: 'Data retention',
        icon: 'list',
        description: 'Older sensor readings, resolved alerts and audit entries are deleted nightly at 03:30.',
        fields: ['retention_days'],
    },
];

/**
 * Whether any validation error belongs to one of a section's fields (list fields report as `name.0`).
 */
function sectionHasErrors(section, errors) {
    return Object.keys(errors).some((key) => section.fields.some((field) => key === field || key.startsWith(`${field}.`)));
}

export default function Settings({ values, timezones }) {
    const form = useForm({ ...values, telegram_bot_token: '', telegram_clear: false });
    const [testing, setTesting] = useState(false);
    const [active, setActive] = useState(() => SECTIONS.find((s) => `#${s.id}` === window.location.hash)?.id ?? SECTIONS[0].id);
    const { data, setData, errors } = form;

    // Keep the open section in the URL so a reload or shared link lands on it.
    useEffect(() => window.history.replaceState(window.history.state, '', `#${active}`), [active]);

    const submit = (e) => {
        e.preventDefault();
        form.put('/settings', {
            preserveScroll: true,
            onSuccess: () => form.setData('telegram_bot_token', ''),
            // Only one section is on screen, so jump to the first one with a problem.
            onError: (errs) => {
                const failing = SECTIONS.find((section) => sectionHasErrors(section, errs));
                if (failing) setActive(failing.id);
            },
        });
    };

    const sendTest = () => {
        setTesting(true);
        router.post('/settings/test-notification', {}, { preserveScroll: true, onFinish: () => setTesting(false) });
    };

    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const section = SECTIONS.find((s) => s.id === active);

    const fields = {
        time: (
            <>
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
            </>
        ),
        alerts: (
            <>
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
            </>
        ),
        notifications: (
            <>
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
            </>
        ),
        'daily-summary': (
            <>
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
            </>
        ),
        retention: (
            <>
                <NumberField form={form} name="retention_days" label="Keep data for" unit="days" hint="0 keeps everything. Export your data before lowering this." />
            </>
        ),
    };

    return (
        <>
            <Head title="Settings" />

            <PageHeader title="Settings" subtitle="Thresholds, notifications and data handling for this home." />

            <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-[16rem_1fr]">
                <nav
                    aria-label="Settings sections"
                    className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1 lg:sticky lg:top-20 lg:mx-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0"
                >
                    {SECTIONS.map((item) => {
                        const current = item.id === active;

                        return (
                            <button
                                key={item.id}
                                type="button"
                                onClick={() => setActive(item.id)}
                                aria-current={current ? 'page' : undefined}
                                className={`flex h-10 shrink-0 items-center gap-3 rounded-md px-3 text-left text-sm whitespace-nowrap transition-colors ${
                                    current ? 'bg-accent-soft font-semibold text-accent-soft-ink' : 'text-ink hover:bg-wash'
                                }`}
                            >
                                <Icon name={item.icon} className={`size-[18px] shrink-0 ${current ? '' : 'text-ink-2'}`} />
                                <span className="flex-1">{item.label}</span>
                                {sectionHasErrors(item, errors) && <span className="size-2 rounded-full bg-[var(--status-critical)]" title="Has errors" />}
                            </button>
                        );
                    })}
                </nav>

                <form onSubmit={submit}>
                    <SettingsSection
                        title={section.label}
                        description={section.description}
                        actions={
                            <>
                                {form.isDirty && <span className="text-xs text-muted">Unsaved changes</span>}
                                {active === 'notifications' && (
                                    <Button size="sm" variant="secondary" icon="send" loading={testing} onClick={sendTest}>
                                        Send test
                                    </Button>
                                )}
                                <Button type="submit" size="sm" icon="check" loading={form.processing} disabled={!form.isDirty}>
                                    Save changes
                                </Button>
                            </>
                        }
                    >
                        {fields[active]}
                    </SettingsSection>
                </form>
            </div>
        </>
    );
}

Settings.layout = (page) => <AppLayout>{page}</AppLayout>;

function firstError(errors, prefix) {
    return Object.entries(errors).find(([key]) => key.startsWith(prefix))?.[1];
}
