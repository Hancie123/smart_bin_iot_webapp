import Card from '../../../Components/ui/Card';
import { formatDuration } from './format';

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const time = (value) => (value ? timeFormat.format(new Date(value)) : '—');

/**
 * Night-by-night detail: the quiet spell's start and end, get-ups and bathroom visits.
 */
export default function NightTable({ nights, hasBathroom }) {
    return (
        <Card title="Night by night" subtitle="Newest first" padded={false}>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[620px] text-left text-sm">
                    <thead className="text-xs text-muted">
                        <tr className="border-b border-hairline">
                            <th className="px-4 py-2 font-medium sm:px-5">Night of</th>
                            <th className="px-3 py-2 font-medium">Quiet from</th>
                            <th className="px-3 py-2 font-medium">Until</th>
                            <th className="px-3 py-2 text-right font-medium">Longest rest</th>
                            <th className="px-3 py-2 text-right font-medium">Get-ups</th>
                            <th className="px-3 py-2 text-right font-medium">Bathroom</th>
                            <th className="px-4 py-2 text-right font-medium sm:px-5">Activations</th>
                        </tr>
                    </thead>
                    <tbody className="tabular-nums">
                        {nights.map((n) => (
                            <tr key={n.date} className="border-b border-hairline last:border-0">
                                <td className="px-4 py-2.5 font-medium text-ink sm:px-5">
                                    {dayFormat.format(new Date(`${n.date}T12:00:00`))}
                                    {n.inProgress && <span className="ml-2 rounded-full bg-accent-soft px-2 py-0.5 text-[11px] font-medium text-accent-soft-ink">Tonight</span>}
                                </td>
                                {n.hasData ? (
                                    <>
                                        <td className="px-3 py-2.5 text-ink-2">{time(n.restFrom)}</td>
                                        <td className="px-3 py-2.5 text-ink-2">{time(n.restTo)}</td>
                                        <td className="px-3 py-2.5 text-right text-ink">{formatDuration(n.restMinutes)}</td>
                                        <td className="px-3 py-2.5 text-right text-ink-2">{n.getUps}</td>
                                        <td className="px-3 py-2.5 text-right text-ink-2">{hasBathroom ? n.bathroomVisits : '—'}</td>
                                        <td className="px-4 py-2.5 text-right text-ink-2 sm:px-5">{n.activations}</td>
                                    </>
                                ) : (
                                    <td colSpan={6} className="px-3 py-2.5 text-muted sm:pr-5">
                                        No data recorded
                                    </td>
                                )}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
