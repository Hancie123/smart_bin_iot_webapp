import Card from '../../../../Components/ui/Card';

const COLUMNS = ['Zone', 'Bins reporting', 'Reached full', 'Times emptied', 'Avg peak fill', 'Strong odour'];

/**
 * The day per zone, side by side. Hidden until zones are set up.
 */
export default function ZonesSection({ zones }) {
    if (!zones || zones.length === 0) {
        return null;
    }

    return (
        <Card title="Zones" subtitle="How each area compared" padded={false} className="print:break-inside-avoid">
            <div className="overflow-x-auto">
                <table className="w-full min-w-[640px] text-left text-sm tabular-nums">
                    <thead className="text-xs text-muted">
                        <tr>
                            {COLUMNS.map((label, i) => (
                                <th key={label} className={`px-4 py-2 font-medium first:pl-4 sm:first:pl-5 ${i > 0 ? 'text-right' : ''}`}>
                                    {label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-hairline">
                        {zones.map((zone) => (
                            <tr key={zone.name ?? 'none'}>
                                <td className="px-4 py-2.5 font-medium sm:pl-5">{zone.name ?? <span className="text-muted">No zone</span>}</td>
                                <td className="px-4 py-2.5 text-right">
                                    {zone.reporting} / {zone.bins}
                                </td>
                                <td className="px-4 py-2.5 text-right">{zone.reachedFull}</td>
                                <td className="px-4 py-2.5 text-right">{zone.emptied}</td>
                                <td className="px-4 py-2.5 text-right">{zone.averagePeakFill === null ? '—' : `${zone.averagePeakFill}%`}</td>
                                <td className="px-4 py-2.5 text-right sm:pr-5">{zone.strongOdour}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </Card>
    );
}
