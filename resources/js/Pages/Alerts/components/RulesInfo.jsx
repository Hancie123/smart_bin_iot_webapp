import { usePage } from '@inertiajs/react';
import { useSettings } from '../../../Components/Dashboard/hooks';
import Icon from '../../../Components/Icon';
import Button from '../../../Components/ui/Button';
import SeverityIcon from '../../../Components/ui/SeverityIcon';

const GROUPS = {
    critical: { label: 'Critical', hint: 'Act now.' },
    warning: { label: 'Warning', hint: 'Plan for it.' },
};

// Lowest first, as in Alert::SEVERITIES.
const SEVERITY_RANK = ['info', 'warning', 'critical'];

const LIFECYCLE = [
    ['bell', 'Raised', 'The check that runs every minute finds the condition and opens an alert. Alerts at or above your notification level also go to your notification channels and the bin’s zone team.'],
    ['check', 'Acknowledged', 'Someone has seen it and is on it. It leaves “Needs attention” but stays open.'],
    ['checkAll', 'Resolved', 'Closes on its own once the condition clears. Resolving by hand silences it until it clears; it is raised again only if the problem comes back.'],
];

/**
 * What raises an alert, with the current thresholds, so staff know what to expect. Shown in
 * the "How alerts are raised" side panel on the Alerts page.
 */
export default function RulesInfo() {
    const s = useSettings();
    const { auth } = usePage().props;
    const notified = (severity) => SEVERITY_RANK.indexOf(severity) >= SEVERITY_RANK.indexOf(s.notify_min_severity ?? 'warning');

    const rules = [
        { severity: 'critical', title: 'Bin full', threshold: `≥ ${s.bin_full_percent}% full`, text: 'The latest fill reading reaches the full level.' },
        {
            severity: 'critical',
            title: 'Fire risk',
            threshold: `≥ ${s.fire_temperature}°C or +${s.fire_temperature_rise}°C in 30 min`,
            text: 'Hot, or heating fast, while the gas reading has at least doubled past the moderate odour level.',
        },
        { severity: 'critical', title: 'Bin knocked over', threshold: 'Tilt or tamper', text: 'The bin’s tilt or tamper sensor is triggered.' },
        { severity: 'critical', title: 'Bin moved', threshold: `> ${s.bin_moved_metres} m away`, text: 'Its GPS puts it away from where it belongs.' },
        { severity: 'critical', title: 'Data collection stopped', threshold: `${s.listener_offline_minutes} min silent`, text: 'The MQTT collector has stopped checking in, so no bin data is arriving.' },
        { severity: 'warning', title: 'Full soon', threshold: `Within ${s.forecast_alert_hours} h`, text: 'The bin’s fill trend says it will be full soon.' },
        {
            severity: 'warning',
            title: 'Strong odour',
            threshold: `≥ ${s.odour_strong_ppm} ppm · organic ${s.organic_odour_strong_ppm} ppm`,
            text: `Or past the moderate level (${s.odour_moderate_ppm} / ${s.organic_odour_moderate_ppm} ppm) while ${s.odour_hot_temperature}°C or hotter, or ${s.odour_stale_hours} h since it was emptied.`,
        },
        { severity: 'warning', title: 'Low battery', threshold: `≤ ${s.battery_low_percent}%`, text: 'The bin device’s battery needs changing.' },
        { severity: 'warning', title: 'Bin offline', threshold: `${s.bin_offline_minutes} min silent`, text: 'The bin has stopped reporting.' },
    ];

    return (
        <div className="space-y-8 px-5 py-6 text-sm sm:px-6">
            {Object.entries(GROUPS).map(([severity, group]) => (
                <section key={severity} aria-labelledby={`rules-${severity}`}>
                    <div className="flex items-baseline justify-between gap-3 border-b border-hairline pb-2">
                        <h3 id={`rules-${severity}`} className="flex items-center gap-2 text-sm font-semibold text-ink">
                            <SeverityIcon severity={severity} className="size-4 self-center" />
                            {group.label}
                        </h3>
                        <p className="text-right text-xs text-muted">
                            {group.hint} {notified(severity) ? 'Also sent to your notification channels.' : 'Shown here and on the dashboard only.'}
                        </p>
                    </div>
                    <dl className="divide-y divide-hairline">
                        {rules
                            .filter((rule) => rule.severity === severity)
                            .map((rule) => (
                                <div key={rule.title} className="grid gap-x-6 gap-y-0.5 py-3 sm:grid-cols-[11rem_1fr]">
                                    <dt className="font-medium text-ink">{rule.title}</dt>
                                    <dd>
                                        <span className="font-medium text-ink tabular-nums">{rule.threshold}</span>
                                        <span className="mt-0.5 block text-xs leading-relaxed text-ink-2">{rule.text}</span>
                                    </dd>
                                </div>
                            ))}
                    </dl>
                </section>
            ))}

            <section aria-labelledby="rules-lifecycle">
                <h3 id="rules-lifecycle" className="mb-3 border-b border-hairline pb-2 text-sm font-semibold text-ink">
                    What happens next
                </h3>
                <ol className="relative space-y-5">
                    {LIFECYCLE.map(([icon, title, text], index) => (
                        <li key={title} className="relative flex gap-3">
                            {index < LIFECYCLE.length - 1 && <span className="absolute top-9 bottom-[-20px] left-[17px] w-px bg-hairline" aria-hidden="true" />}
                            <span className="relative grid size-9 shrink-0 place-items-center rounded-full border border-hairline bg-surface text-ink">
                                <Icon name={icon} className="size-4" />
                            </span>
                            <div className="pt-1.5">
                                <p className="font-semibold text-ink">
                                    <span className="mr-1.5 text-muted tabular-nums">{index + 1}.</span>
                                    {title}
                                </p>
                                <p className="mt-0.5 text-xs leading-relaxed text-ink-2">{text}</p>
                            </div>
                        </li>
                    ))}
                </ol>
            </section>

            {auth.can.manage && (
                <div className="flex flex-col gap-3 rounded-lg border border-hairline bg-wash p-4 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <p className="font-semibold text-ink">Thresholds and notifications</p>
                        <p className="mt-0.5 text-xs text-ink-2">Every value above comes from Settings and updates here when you change it.</p>
                    </div>
                    <Button href="/settings" variant="secondary" icon="settings" size="sm">
                        Open settings
                    </Button>
                </div>
            )}
        </div>
    );
}
