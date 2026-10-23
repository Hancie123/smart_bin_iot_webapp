import { Link, usePage } from '@inertiajs/react';
import { useSettings } from '../../../Components/Dashboard/hooks';
import SeverityIcon from '../../../Components/ui/SeverityIcon';

/**
 * What raises an alert, with the current thresholds, so carers know what to expect.
 */
export default function RulesInfo() {
    const s = useSettings();
    const { auth } = usePage().props;
    const pad = (h) => `${String(h).padStart(2, '0')}:00`;

    const rules = [
        ['critical', 'No movement', `No motion anywhere for ${s.inactivity_hours} hours during the day (${pad(s.night_end)}–${pad(s.night_start)}).`],
        ['critical', 'Data collection stopped', `The MQTT collector hasn't checked in for ${s.listener_offline_minutes} minutes.`],
        ['warning', 'Cold room', `A room stays below ${s.cold_threshold}°C for ${s.cold_minutes} minutes.`],
        ['warning', 'Less activity than usual', `Today's activity so far is under ${s.low_activity_percent}% of the typical day (needs 3+ days of history).`],
        ['warning', 'Sensor offline', `A motion sensor is silent for ${s.offline_motion_minutes} minutes, or a temperature sensor for ${s.offline_environment_minutes}.`],
        ['warning', 'Low battery', `A sensor battery is at ${s.low_battery}% or less.`],
        ['info', 'Night-time activity', `Motion between ${pad(s.night_start)} and ${pad(s.night_end)}, with get-ups and bathroom visits.`],
    ];

    return (
        <details className="rounded-xl border border-hairline bg-surface shadow-card p-4 text-sm sm:p-5">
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
