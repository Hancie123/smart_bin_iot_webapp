import { Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { FILL_LEVELS, FillBar, HealthBadges, ODOUR_LEVELS, OdourBadge, WASTE_TYPES, WasteTypeTag, forecastText, formatCoordinates, hasLocation, mapsUrl } from '../../../Components/Bins/status';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import Icon from '../../../Components/Icon';
import { EmptyState } from '../../../Components/ui/Card';

const COLUMNS = ['Bin', 'Fill level', 'Odour', 'Location', 'Device', 'Last seen'];

/**
 * Every bin, fullest first, searchable by name, code, address, zone, waste type or status.
 * Laid out for the "View bins" side panel: search bar on top, then the table edge to edge.
 */
export default function BinTable({ bins, now, onEdit }) {
    const { auth } = usePage().props;
    const manage = auth.can.manage;
    const [query, setQuery] = useState('');

    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = bins
        .filter((b) => {
            const text = [b.name, b.code, b.address, b.zoneName, WASTE_TYPES[b.wasteType]?.label, FILL_LEVELS[b.fillLevel]?.label, ODOUR_LEVELS[b.odourLevel]?.label, b.online ? 'online' : 'offline', b.device?.name, b.device?.model]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();

            return terms.every((term) => text.includes(term));
        })
        .sort((a, b) => (b.fillPercent ?? -1) - (a.fillPercent ?? -1) || a.name.localeCompare(b.name));

    const remove = (bin) => {
        if (confirm(`Delete ${bin.name} and all of its readings? A device that is still running will add the bin again on its next message.`)) {
            router.delete(`/bins/${bin.id}`, { preserveScroll: true });
        }
    };

    return (
        <div>
            {bins.length > 0 && (
                <div className="flex items-center gap-3 border-b border-hairline px-5 py-3">
                    <label className="relative min-w-0 flex-1">
                        <span className="sr-only">Search bins</span>
                        <Icon name="search" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
                        <input
                            type="search"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Search name, code, zone, address or status"
                            className="h-9 w-full rounded-md border border-hairline bg-surface pr-3 pl-8.5 text-sm text-ink outline-none placeholder:text-muted focus:border-[var(--accent)]"
                        />
                    </label>
                    {query && (
                        <p className="shrink-0 text-xs text-muted" aria-live="polite">
                            {shown.length} of {bins.length}
                        </p>
                    )}
                </div>
            )}

            <section aria-label="Bins">
                {bins.length === 0 ? (
                    <EmptyState plain icon="trash" title="No bins yet">
                        Bins appear when their device publishes to <code>smart_bin/bin/&lt;code&gt;</code>
                        {manage ? ', or add one now.' : '.'}
                    </EmptyState>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[860px] text-left text-[13px]">
                            <thead className="border-b border-table-head-border bg-table-head-bg text-xs font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                                <tr>
                                    {COLUMNS.map((label) => (
                                        <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 sm:first:pl-5">
                                            {label}
                                        </th>
                                    ))}
                                    {manage && (
                                        <th scope="col" className="h-10 px-4 text-right font-semibold whitespace-nowrap sm:pr-5">
                                            Actions
                                        </th>
                                    )}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-table-row-border [&>tr:nth-child(even)]:bg-table-zebra">
                                {shown.length === 0 && (
                                    <tr>
                                        <td colSpan={COLUMNS.length + (manage ? 1 : 0)}>
                                            <EmptyState plain variant="search" icon="trash" title="No matching bins">
                                                No bins match “{query}”. Try a code, name, address or zone.
                                            </EmptyState>
                                        </td>
                                    </tr>
                                )}
                                {shown.map((bin) => (
                                    <tr key={bin.id} className="group h-10 transition-colors hover:bg-table-hover">
                                        <td className="py-2.5 pr-4 pl-4 sm:pl-5">
                                            <Link href={`/bins/${bin.id}`} className="flex items-center gap-3 rounded-md">
                                                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-wash text-ink-2 ring-1 ring-hairline ring-inset">
                                                    <Icon name="trash" className="size-4" />
                                                </span>
                                                <span className="min-w-0">
                                                    <span className="block truncate font-medium text-ink group-hover:underline">{bin.name}</span>
                                                    <span className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted">
                                                        <span className="font-mono">{bin.code}</span>
                                                        <WasteTypeTag type={bin.wasteType} />
                                                        {bin.zoneName && <span>{bin.zoneName}</span>}
                                                    </span>
                                                </span>
                                            </Link>
                                        </td>
                                        <td className="px-4 py-2">
                                            <FillBar bin={bin} />
                                            {bin.online && bin.fillLevel !== 'full' && forecastText(bin, now) && (
                                                <p className="mt-1 text-xs text-muted" title={`Filling at ${bin.fillRate}% an hour`}>
                                                    {forecastText(bin, now)}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-4 py-2">
                                            <OdourBadge level={bin.odourLevel} />
                                            {(bin.gasPpm !== null || bin.temperature !== null) && (
                                                <p className="mt-0.5 text-xs text-muted tabular-nums">
                                                    {[bin.gasPpm !== null && `${Math.round(bin.gasPpm)} ppm`, bin.temperature !== null && `${bin.temperature.toFixed(1)}°C`]
                                                        .filter(Boolean)
                                                        .join(' · ')}
                                                </p>
                                            )}
                                        </td>
                                        <td className="max-w-56 px-4 py-2">
                                            {bin.address && <p className="truncate text-ink">{bin.address}</p>}
                                            {hasLocation(bin) ? (
                                                <a
                                                    href={mapsUrl(bin)}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    className="mt-0.5 inline-flex items-center gap-1 text-xs text-muted tabular-nums hover:text-ink hover:underline"
                                                >
                                                    <Icon name="map" className="size-3.5" />
                                                    {formatCoordinates(bin)}
                                                </a>
                                            ) : (
                                                !bin.address && <span className="text-muted">No GPS fix yet</span>
                                            )}
                                        </td>
                                        <td className="max-w-48 px-4 py-2">
                                            {bin.device ? (
                                                <>
                                                    <p className="truncate text-ink">{bin.device.name ?? 'Unnamed device'}</p>
                                                    <p className="mt-0.5 truncate text-xs text-muted">
                                                        {[
                                                            bin.device.model,
                                                            bin.device.sensors && `${bin.device.sensors.length} sensor${bin.device.sensors.length === 1 ? '' : 's'}`,
                                                            bin.device.transport === 'mqtt' ? 'MQTT' : 'HTTPS',
                                                        ]
                                                            .filter(Boolean)
                                                            .join(' · ')}
                                                    </p>
                                                </>
                                            ) : (
                                                <span className="text-muted">{bin.hasDeviceToken ? 'Not connected yet' : 'No device'}</span>
                                            )}
                                        </td>
                                        <td className="px-4 py-2 whitespace-nowrap">
                                            {bin.lastSeenAt ? (
                                                <>
                                                    <p className="text-ink">{timeAgo(bin.lastSeenAt, now)}</p>
                                                    <p className="mt-0.5 text-xs tabular-nums">
                                                        {bin.online ? (
                                                            <span className="text-muted">{formatDateTime(bin.lastSeenAt)}</span>
                                                        ) : (
                                                            <StatusBadge status="critical">Offline</StatusBadge>
                                                        )}
                                                    </p>
                                                    <div className="mt-0.5">
                                                        <HealthBadges bin={bin} />
                                                    </div>
                                                </>
                                            ) : (
                                                <span className="text-muted">Never</span>
                                            )}
                                        </td>
                                        {manage && (
                                            <td className="px-4 py-2 sm:pr-5">
                                                <div className="flex justify-end gap-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => onEdit(bin)}
                                                        className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink"
                                                        aria-label={`Edit ${bin.name}`}
                                                    >
                                                        <Icon name="edit" className="size-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => remove(bin)}
                                                        className="grid size-8 place-items-center rounded-md text-muted hover:bg-[var(--danger-soft)] hover:text-[var(--danger-ink)]"
                                                        aria-label={`Delete ${bin.name}`}
                                                    >
                                                        <Icon name="trash" className="size-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        )}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}
