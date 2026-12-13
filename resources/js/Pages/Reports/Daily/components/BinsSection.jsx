import { Link } from '@inertiajs/react';
import { FILL_LEVELS, OdourBadge } from '../../../../Components/Bins/status';
import StatusBadge from '../../../../Components/Dashboard/StatusBadge';
import Card, { EmptyState } from '../../../../Components/ui/Card';

const COLUMNS = ['Bin', 'Peak fill', 'End of day', 'Emptied', 'Peak gas', 'Avg temp', 'Odour'];

/**
 * Each bin's day, fullest first.
 */
export default function BinsSection({ bins }) {
    return (
        <Card title="Bins" subtitle="Fullest first. Emptied counts each drop in fill of 30 points or more." padded={false} className="print:break-inside-avoid">
            {bins.length === 0 ? (
                <EmptyState plain compact icon="trash" title="No bins yet">
                    Bins show here once their devices start reporting.
                </EmptyState>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full min-w-[720px] text-left text-[13px] tabular-nums">
                        <thead className="border-b border-table-head-border bg-table-head-bg text-xs font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                            <tr>
                                {COLUMNS.map((label, i) => (
                                    <th key={label} className={`px-4 py-2 font-medium first:pl-4 sm:first:pl-5 ${i > 0 && i < 6 ? 'text-right' : ''}`}>
                                        {label}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-table-row-border [&>tr:nth-child(even)]:bg-table-zebra">
                            {bins.map((bin) => (
                                <tr key={bin.id} className="h-10 transition-colors hover:bg-table-hover">
                                    <td className="px-4 py-2 sm:pl-5">
                                        <Link href={`/bins/${bin.id}`} className="font-medium text-ink hover:underline">
                                            {bin.name}
                                        </Link>
                                        <span className="ml-2 font-mono text-xs text-muted">{bin.code}</span>
                                    </td>
                                    <td className="px-4 py-2 text-right">
                                        {bin.maxFill === null ? (
                                            <span className="text-muted">—</span>
                                        ) : bin.reachedFull ? (
                                            <StatusBadge status={FILL_LEVELS.full.status}>{bin.maxFill}%</StatusBadge>
                                        ) : (
                                            `${bin.maxFill}%`
                                        )}
                                    </td>
                                    <td className="px-4 py-2 text-right">{bin.lastFill === null ? '—' : `${bin.lastFill}%`}</td>
                                    <td className="px-4 py-2 text-right">{bin.readings ? bin.emptied : '—'}</td>
                                    <td className="px-4 py-2 text-right">{bin.maxGas === null ? '—' : `${bin.maxGas} ppm`}</td>
                                    <td className="px-4 py-2 text-right">{bin.avgTemperature === null ? '—' : `${bin.avgTemperature}°C`}</td>
                                    <td className="px-4 py-2">{bin.readings ? <OdourBadge level={bin.odourLevel} /> : <span className="text-muted">No readings</span>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
        </Card>
    );
}
