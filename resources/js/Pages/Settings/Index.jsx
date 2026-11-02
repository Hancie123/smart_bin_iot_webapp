import { Head, router, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import { EmailListInput, PasswordInput, Select, TextInput, Toggle } from '../../Components/ui/Form';
import AppLayout from '../../Layouts/AppLayout';
import NumberField from './components/NumberField';
import SettingsSection, { SettingRow, SettingsGroup } from './components/SettingsSection';

const SECTIONS = [
    {
        id: 'bins',
        label: 'Bins & alerts',
        icon: 'trash',
        description: 'When a bin counts as full, how gas readings map to odour, and when a bin or the collector counts as offline. Rules are checked every minute.',
        fields: [
            'bin_nearly_full_percent',
            'bin_full_percent',
            'odour_moderate_ppm',
            'odour_strong_ppm',
            'odour_hot_temperature',
            'organic_odour_moderate_ppm',
            'organic_odour_strong_ppm',
            'odour_stale_hours',
            'fire_temperature',
            'fire_temperature_rise',
            'forecast_alert_hours',
            'battery_low_percent',
            'bin_moved_metres',
            'bin_offline_minutes',
            'listener_offline_minutes',
        ],
    },
    {
        id: 'routes',
        label: 'Collection routes',
        icon: 'route',
        description: 'Where rounds start and finish, and how full a bin must be to be picked up.',
        fields: ['route_fill_threshold', 'depot_name', 'depot_latitude', 'depot_longitude', 'dispatch_phone'],
    },
    {
        id: 'time',
        label: 'Time zone',
        icon: 'clock',
        description: 'Used for dates and times, exports and the daily summary.',
        fields: ['timezone'],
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
        description: 'A morning report of the previous day, by email and Telegram.',
        fields: ['daily_report_enabled', 'daily_report_time', 'daily_report_emails'],
    },
    {
        id: 'retention',
        label: 'Data retention',
        icon: 'list',
        description: 'Older bin readings, resolved alerts and audit entries are deleted nightly at 03:30.',
        fields: ['retention_days'],
    },
];

// The Bins & alerts section is long, so its groups are tabs across the top of the panel.
const BIN_TABS = [
    { id: 'fill', label: 'Fill level', fields: ['bin_nearly_full_percent', 'bin_full_percent', 'forecast_alert_hours'] },
    {
        id: 'odour',
        label: 'Odour',
        fields: ['odour_moderate_ppm', 'odour_strong_ppm', 'organic_odour_moderate_ppm', 'organic_odour_strong_ppm', 'odour_hot_temperature', 'odour_stale_hours'],
    },
    { id: 'fire', label: 'Fire risk', fields: ['fire_temperature', 'fire_temperature_rise'] },
    { id: 'health', label: 'Device health', fields: ['battery_low_percent', 'bin_moved_metres', 'bin_offline_minutes', 'listener_offline_minutes'] },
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
    const [binTab, setBinTab] = useState(BIN_TABS[0].id);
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

                const failingTab = BIN_TABS.find((tab) => sectionHasErrors(tab, errs));
                if (failing?.id === 'bins' && failingTab) setBinTab(failingTab.id);
            },
        });
    };

    const discard = () => {
        form.reset();
        form.clearErrors();
    };

    const sendTest = () => {
        setTesting(true);
        router.post('/settings/test-notification', {}, { preserveScroll: true, onFinish: () => setTesting(false) });
    };

    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const section = SECTIONS.find((s) => s.id === active);

    const fields = {
        time: (
            <SettingsGroup>
                <SettingRow
                    label="Time zone"
                    htmlFor="timezone"
                    hint={data.timezone !== browserTz ? `Your browser is in ${browserTz}.` : 'Matches this browser.'}
                    error={errors.timezone}
                >
                    <Select id="timezone" value={data.timezone} onChange={(e) => setData('timezone', e.target.value)}>
                        {timezones.map((tz) => (
                            <option key={tz} value={tz}>
                                {tz}
                            </option>
                        ))}
                    </Select>
                </SettingRow>
            </SettingsGroup>
        ),
        bins: (
            <>
                <div role="tablist" aria-label="Bins & alerts" className="flex gap-6 overflow-x-auto px-4 sm:px-6">
                    {BIN_TABS.map((tab) => {
                        const current = tab.id === binTab;

                        return (
                            <button
                                key={tab.id}
                                type="button"
                                role="tab"
                                id={`bin-tab-${tab.id}`}
                                aria-selected={current}
                                aria-controls={`bin-panel-${tab.id}`}
                                onClick={() => setBinTab(tab.id)}
                                className={`-mb-px flex h-11 shrink-0 items-center gap-2 border-b-2 text-sm whitespace-nowrap transition-colors ${
                                    current ? 'border-[var(--accent)] font-semibold text-ink' : 'border-transparent text-ink-2 hover:text-ink'
                                }`}
                            >
                                {tab.label}
                                {sectionHasErrors(tab, errors) && <span className="size-1.5 rounded-full bg-[var(--status-critical)]" title="Has errors" />}
                            </button>
                        );
                    })}
                </div>
                <div role="tabpanel" id={`bin-panel-${binTab}`} aria-labelledby={`bin-tab-${binTab}`}>
                    {binTab === 'fill' && (
                        <SettingsGroup description="How full a bin must be to show as nearly full or full on maps, lists and rounds.">
                            <NumberField form={form} name="bin_nearly_full_percent" label="Nearly full from" unit="% full" hint="Shown in amber." />
                            <NumberField form={form} name="bin_full_percent" label="Full from" unit="% full" hint="Shown in red. Raises a critical alert." />
                            <NumberField form={form} name="forecast_alert_hours" label="Warn before full" unit="hours ahead" hint="From each bin's fill trend over the last two days." />
                        </SettingsGroup>
                    )}
                    {binTab === 'odour' && (
                        <SettingsGroup description="How the gas sensor's reading maps to fresh, moderate and strong.">
                            <NumberField form={form} name="odour_moderate_ppm" label="Moderate odour from" unit="ppm gas" hint="General and recycling bins." />
                            <NumberField form={form} name="odour_strong_ppm" label="Strong odour from" unit="ppm gas" hint="Raises a warning alert." />
                            <NumberField form={form} name="organic_odour_moderate_ppm" label="Organic: moderate from" unit="ppm gas" hint="Food and garden waste smells sooner." />
                            <NumberField form={form} name="organic_odour_strong_ppm" label="Organic: strong from" unit="ppm gas" hint="Raises a warning alert." />
                            <NumberField form={form} name="odour_hot_temperature" label="Hot bin from" unit="°C" step="0.5" hint="At or above this, a moderate odour counts as strong." />
                            <NumberField
                                form={form}
                                name="odour_stale_hours"
                                label="Stale after"
                                unit="hours since emptied"
                                hint="After this, a moderate odour counts as strong. Counts double for organic bins."
                            />
                        </SettingsGroup>
                    )}
                    {binTab === 'fire' && (
                        <SettingsGroup description="Either condition, together with a gas spike, raises a critical fire alert.">
                            <NumberField form={form} name="fire_temperature" label="Temperature from" unit="°C" step="0.5" hint="A bin this hot or hotter." />
                            <NumberField form={form} name="fire_temperature_rise" label="Or a rise of" unit="°C in 30 min" step="0.5" hint="A bin heating up this fast." />
                        </SettingsGroup>
                    )}
                    {binTab === 'health' && (
                        <SettingsGroup description="When a bin's device or the data collector needs a check.">
                            <NumberField form={form} name="battery_low_percent" label="Low battery at" unit="% or less" hint="Raises a warning alert." />
                            <NumberField form={form} name="bin_moved_metres" label="Bin moved after" unit="metres from home" hint="Possible theft or misplacement. Raises a critical alert." />
                            <NumberField form={form} name="bin_offline_minutes" label="Bin offline after" unit="minutes silent" hint="Raises a warning alert." />
                            <NumberField form={form} name="listener_offline_minutes" label="Collector stopped after" unit="minutes silent" hint="No bin data is arriving. Raises a critical alert." />
                        </SettingsGroup>
                    )}
                </div>
            </>
        ),
        notifications: (
            <>
                <SettingsGroup title="Alerts" description="Who hears about new alerts outside the app.">
                    <SettingRow label="Notify for" htmlFor="notify_min_severity" hint="Lower-severity alerts stay in the app only." error={errors.notify_min_severity}>
                        <Select id="notify_min_severity" value={data.notify_min_severity} onChange={(e) => setData('notify_min_severity', e.target.value)}>
                            <option value="critical">Critical only</option>
                            <option value="warning">Warning and critical</option>
                            <option value="info">Everything, including info</option>
                        </Select>
                    </SettingRow>
                    <SettingRow
                        label="Email recipients"
                        htmlFor="notify_emails"
                        hint="Separate addresses with commas."
                        error={errors.notify_emails || firstError(errors, 'notify_emails.')}
                    >
                        <EmailListInput id="notify_emails" value={data.notify_emails} onChange={(v) => setData('notify_emails', v)} />
                    </SettingRow>
                </SettingsGroup>
                <SettingsGroup title="Telegram" description="Send alerts to a person or group through your own Telegram bot.">
                    <SettingRow
                        label="Bot token"
                        htmlFor="telegram_bot_token"
                        hint={values.telegram_configured ? 'A token is saved. Leave blank to keep it.' : 'Create a bot with @BotFather.'}
                        error={errors.telegram_bot_token}
                    >
                        <PasswordInput
                            id="telegram_bot_token"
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
                    </SettingRow>
                    <SettingRow label="Chat ID" htmlFor="telegram_chat_id" hint="The person or group the bot messages." error={errors.telegram_chat_id}>
                        <TextInput id="telegram_chat_id" value={data.telegram_chat_id ?? ''} onChange={(e) => setData('telegram_chat_id', e.target.value)} />
                    </SettingRow>
                </SettingsGroup>
            </>
        ),
        'daily-summary': (
            <SettingsGroup>
                <div className="py-4">
                    <Toggle
                        id="daily_report_enabled"
                        checked={data.daily_report_enabled}
                        onChange={(on) => setData('daily_report_enabled', on)}
                        label="Send the daily summary"
                        description="Requires the scheduler (php artisan schedule:work) to be running."
                    />
                </div>
                <SettingRow label="Send at" htmlFor="daily_report_time" hint="In the time zone set under Time zone." error={errors.daily_report_time}>
                    <TextInput id="daily_report_time" type="time" value={data.daily_report_time} onChange={(e) => setData('daily_report_time', e.target.value)} />
                </SettingRow>
                <SettingRow
                    label="Email recipients"
                    htmlFor="daily_report_emails"
                    hint="Separate addresses with commas."
                    error={errors.daily_report_emails || firstError(errors, 'daily_report_emails.')}
                >
                    <EmailListInput id="daily_report_emails" value={data.daily_report_emails} onChange={(v) => setData('daily_report_emails', v)} />
                </SettingRow>
            </SettingsGroup>
        ),
        routes: (
            <>
                <SettingsGroup title="Pickup">
                    <NumberField form={form} name="route_fill_threshold" label="Collect bins from" unit="% full" hint="The default on the Routes and Today screens and in the driver app." />
                </SettingsGroup>
                <SettingsGroup title="Depot" description="Where rounds start and finish. Leave empty to start from the first bin.">
                    <SettingRow label="Name" htmlFor="depot_name" hint="Shown as the start of each round." error={errors.depot_name}>
                        <TextInput id="depot_name" value={data.depot_name ?? ''} onChange={(e) => setData('depot_name', e.target.value)} placeholder="e.g. Municipal yard" />
                    </SettingRow>
                    <SettingRow label="Coordinates" htmlFor="depot_latitude" hint="Right-click the depot in Google Maps to copy them." error={errors.depot_latitude || errors.depot_longitude}>
                        <div className="grid grid-cols-2 gap-2">
                            <TextInput
                                id="depot_latitude"
                                type="number"
                                step="any"
                                aria-label="Depot latitude"
                                placeholder="Latitude"
                                value={data.depot_latitude ?? ''}
                                onChange={(e) => setData('depot_latitude', e.target.value)}
                                error={errors.depot_latitude}
                            />
                            <TextInput
                                id="depot_longitude"
                                type="number"
                                step="any"
                                aria-label="Depot longitude"
                                placeholder="Longitude"
                                value={data.depot_longitude ?? ''}
                                onChange={(e) => setData('depot_longitude', e.target.value)}
                                error={errors.depot_longitude}
                            />
                        </div>
                    </SettingRow>
                </SettingsGroup>
                <SettingsGroup title="Dispatch" description="Drivers call this number from the app, and fall back to it when an SOS can’t reach the server.">
                    <SettingRow label="Phone number" htmlFor="dispatch_phone" hint="With the country code, e.g. +977 1 4000000." error={errors.dispatch_phone}>
                        <TextInput id="dispatch_phone" type="tel" value={data.dispatch_phone ?? ''} onChange={(e) => setData('dispatch_phone', e.target.value)} placeholder="+977 1 4000000" error={errors.dispatch_phone} />
                    </SettingRow>
                </SettingsGroup>
            </>
        ),
        retention: (
            <SettingsGroup>
                <NumberField form={form} name="retention_days" label="Keep data for" unit="days" hint="0 keeps everything. Export your data before lowering this." />
            </SettingsGroup>
        ),
    };

    return (
        <>
            <Head title="Settings" />

            <PageHeader title="Settings" />

            <div className="grid items-start gap-4 sm:gap-6 lg:grid-cols-[15rem_1fr]">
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
                                    current ? 'bg-accent-soft font-semibold text-accent-soft-ink' : 'text-ink-2 hover:bg-wash hover:text-ink'
                                }`}
                            >
                                <Icon name={item.icon} className="size-[18px] shrink-0" />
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
                            active === 'notifications' && (
                                <Button size="sm" variant="secondary" icon="send" loading={testing} onClick={sendTest}>
                                    Send test
                                </Button>
                            )
                        }
                        footer={
                            <>
                                <p className="mr-auto text-xs text-muted" aria-live="polite">
                                    {form.isDirty ? 'You have unsaved changes.' : form.recentlySuccessful ? 'Saved.' : 'All changes saved.'}
                                </p>
                                {form.isDirty && (
                                    <Button variant="ghost" size="sm" onClick={discard}>
                                        Discard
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
