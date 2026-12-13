import { Head, Link, router } from '@inertiajs/react';
import StatTile from '../../Components/Dashboard/StatTile';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import { EmptyState } from '../../Components/ui/Card';
import { Select } from '../../Components/ui/Form';
import Pagination from '../../Components/ui/Pagination';
import AppLayout from '../../Layouts/AppLayout';

const COLUMNS = ['When', 'Bin', 'Zone', 'Fill before', 'Emptied by'];

/**
 * Every time a bin was emptied: proof the work was done, per bin and per driver.
 */
export default function Collections({ collections, filters, drivers, zones, bins, counts }) {
    const filter = (changes) =>
        router.get(
            '/collections',
            Object.fromEntries(Object.entries({ ...filters, ...changes, page: undefined }).filter(([, value]) => value)),
            { preserveState: true, preserveScroll: true, replace: true },
        );

    return (
        <>
            <Head title="Collections" />

            <PageHeader title="Collections" />

            <div className="space-y-4 sm:space-y-6">
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-3">
                    <StatTile icon="check" label="Emptied today" value={counts.today} />
                    <StatTile icon="clock" label="Last 7 days" value={counts.week} />
                    <StatTile
                        icon="users"
                        label="Confirmed by a driver"
                        value={counts.confirmedWeek}
                        detail={counts.week ? `${Math.round((counts.confirmedWeek / counts.week) * 100)}% of this week's collections` : 'Last 7 days'}
                    />
                </section>

                <div className="flex flex-wrap items-center justify-end gap-2 sm:flex-nowrap">
                    <Select compact aria-label="Driver" value={filters.driver ?? ''} onChange={(e) => filter({ driver: e.target.value })} className="w-full sm:w-48">
                        <option value="">Every driver</option>
                        {drivers.map((driver) => (
                            <option key={driver.id} value={driver.id}>
                                {driver.name}
                            </option>
                        ))}
                    </Select>
                    <Select compact aria-label="Zone" value={filters.zone ?? ''} onChange={(e) => filter({ zone: e.target.value })} className="w-full sm:w-48">
                        <option value="">Every zone</option>
                        {zones.map((zone) => (
                            <option key={zone.id} value={zone.id}>
                                {zone.name}
                            </option>
                        ))}
                    </Select>
                    <Select compact aria-label="Bin" value={filters.bin ?? ''} onChange={(e) => filter({ bin: e.target.value })} className="w-full sm:w-48">
                        <option value="">Every bin</option>
                        {bins.map((bin) => (
                            <option key={bin.id} value={bin.id}>
                                {bin.name}
                            </option>
                        ))}
                    </Select>
                </div>

                <section className="overflow-hidden border-t border-table-head-border bg-surface">
                    {collections.data.length === 0 ? (
                        <EmptyState plain icon="trash" title="No collections yet">
                            Emptying is logged when a bin&apos;s fill drops sharply or a driver marks it emptied.
                        </EmptyState>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[720px] text-left text-[13px]">
                                <thead className="border-b border-table-head-border bg-table-head-bg text-xs font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                                    <tr>
                                        {COLUMNS.map((label) => (
                                            <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 sm:first:pl-5">
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-table-row-border [&>tr:nth-child(even)]:bg-table-zebra">
                                    {collections.data.map((collection) => (
                                        <tr key={collection.id} className="h-10 transition-colors hover:bg-table-hover">
                                            <td className="py-2.5 pr-4 pl-4 whitespace-nowrap sm:pl-5">
                                                <p className="text-ink">{formatDateTime(collection.collectedAt)}</p>
                                                <p className="mt-0.5 text-xs text-muted">{timeAgo(collection.collectedAt)}</p>
                                            </td>
                                            <td className="px-4 py-2">
                                                <Link href={`/bins/${collection.bin.id}`} className="font-medium text-ink hover:underline">
                                                    {collection.bin.name}
                                                </Link>
                                                <span className="ml-2 font-mono text-xs text-muted">{collection.bin.code}</span>
                                            </td>
                                            <td className="px-4 py-2 text-ink-2">{collection.bin.zoneName ?? <span className="text-muted">—</span>}</td>
                                            <td className="px-4 py-2 tabular-nums">{collection.fillBefore === null ? '—' : `${collection.fillBefore}%`}</td>
                                            <td className="px-4 py-2">
                                                {collection.driver ? (
                                                    <StatusBadge status="good">{collection.driver}</StatusBadge>
                                                ) : (
                                                    <StatusBadge status="neutral">Detected by the sensor</StatusBadge>
                                                )}
                                                {collection.verified === false && <StatusBadge status="warning">Truck not seen at the bin</StatusBadge>}
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <Pagination paginator={collections} />
                </section>
            </div>
        </>
    );
}

Collections.layout = (page) => <AppLayout>{page}</AppLayout>;
