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
        ['critical', 'Data collection stopped', `The MQTT collector hasn't checked in for ${s.listener_offline_minutes} minutes.`],
        ['warning', 'Strong odour', `A bin's gas sensor reads ${s.odour_strong_ppm} ppm or more, or ${s.odour_moderate_ppm} ppm or more at ${s.odour_hot_temperature}°C or hotter.`],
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
                State alerts (offline, cold, battery) resolve on their own once the condition clears.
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
