import { Link, usePage } from '@inertiajs/react';
import { useSettings } from '../../../Components/Dashboard/hooks';
import SeverityIcon from '../../../Components/ui/SeverityIcon';

/**
 * What raises an alert, with the current thresholds, so staff know what to expect.
 */
export default function RulesInfo() {
    const s = useSettings();
    const { auth } = usePage().props;

    const rules = [
        ['critical', 'Bin full', `A bin's latest reading is ${s.bin_full_percent}% full or more.`],
        ['critical', 'Fire risk', `A bin is ${s.fire_temperature}°C or hotter, or ${s.fire_temperature_rise}°C warmer than 30 minutes ago, while its gas reading has at least doubled past the moderate odour level.`],
        ['critical', 'Bin knocked over', "A bin's tilt or tamper sensor is triggered."],
        ['critical', 'Bin moved', `A bin's GPS puts it more than ${s.bin_moved_metres} m from where it belongs.`],
        ['critical', 'Data collection stopped', `The MQTT collector hasn't checked in for ${s.listener_offline_minutes} minutes.`],
        ['warning', 'Full soon', `A bin's fill trend says it will be full within ${s.forecast_alert_hours} hours.`],
        [
            'warning',
            'Strong odour',
            `Gas at ${s.odour_strong_ppm} ppm or more (${s.organic_odour_strong_ppm} ppm for organic bins), or past the moderate level (${s.odour_moderate_ppm} / ${s.organic_odour_moderate_ppm} ppm) while ${s.odour_hot_temperature}°C or hotter or ${s.odour_stale_hours} hours since it was emptied.`,
        ],
        ['warning', 'Low battery', `A bin's device battery is at ${s.battery_low_percent}% or less.`],
        ['warning', 'Bin offline', `A bin has not reported for ${s.bin_offline_minutes} minutes.`],
    ];

    return (
        <details className="rounded-md border border-hairline bg-surface p-4 text-sm sm:p-5">
            <summary className="cursor-pointer font-semibold text-ink select-none">How alerts are raised</summary>
            <ul className="mt-3 space-y-2.5">
                {rules.map(([severity, title, text]) => (
                    <li key={title} className="flex gap-2.5">
                        <SeverityIcon severity={severity} className="mt-0.5 size-4 shrink-0" />
                        <span>
                            <span className="font-medium text-ink">{title}.</span> <span className="text-ink-2">{text}</span>
                        </span>
                    </li>
                ))}
            </ul>
            <p className="mt-3 text-xs text-muted">
                Alerts resolve on their own once the condition clears. Resolving one by hand silences it until the condition clears; it is raised again only if the problem comes back after that. A bin's alerts also go to its zone's team.
                {auth.can.manage && (
                    <>
                        {' '}
                        Change thresholds and notifications in{' '}
                        <Link href="/settings" className="font-medium text-accent-soft-ink hover:underline">
                            Settings
                        </Link>
                        .
                    </>
                )}
            </p>
        </details>
    );
}
