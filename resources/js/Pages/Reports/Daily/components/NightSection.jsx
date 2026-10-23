import Card from '../../../../Components/ui/Card';
import { formatDuration } from '../../../Sleep/components/format';

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

export default function NightSection({ night }) {
    const rows = [
        ['Longest rest', formatDuration(night.restMinutes)],
        ['Quiet from', night.restFrom ? timeFormat.format(new Date(night.restFrom)) : '—'],
        ['Quiet until', night.restTo ? timeFormat.format(new Date(night.restTo)) : '—'],
        ['Get-ups', night.getUps],
        ['Bathroom visits', night.bathroomVisits],
        ['Night-time activations', night.activations],
    ];

    return (
        <Card title="The night before" subtitle="Estimated from motion sensors" className="print:break-inside-avoid">
            {night.hasData ? (
                <dl className="divide-y divide-hairline text-sm">
                    {rows.map(([label, value]) => (
                        <div key={label} className="flex justify-between gap-4 py-2 first:pt-0 last:pb-0">
                            <dt className="text-ink-2">{label}</dt>
                            <dd className="font-semibold text-ink tabular-nums">{value}</dd>
                        </div>
                    ))}
                </dl>
            ) : (
                <p className="text-sm text-muted">No motion data for that night.</p>
            )}
        </Card>
    );
}
