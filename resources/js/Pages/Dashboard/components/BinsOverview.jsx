import { Link } from '@inertiajs/react';
import { useState } from 'react';
import BinMap from '../../../Components/Bins/BinMap';
import MapModeToggle, { MapLegend } from '../../../Components/Bins/MapModeToggle';
import { FillBar, HealthBadges, OdourBadge, forecastText } from '../../../Components/Bins/status';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import Card, { EmptyState } from '../../../Components/ui/Card';

const SHOWN = 6;

/**
 * How soon a bin needs emptying: full bins first, then the ones forecast to fill soonest, then
 * the rest by fill.
 */
function urgency(bin) {
    if (bin.fillLevel === 'full') return -1000 + -(bin.fillPercent ?? 0);
    if (bin.hoursToFull !== null && bin.hoursToFull !== undefined) return bin.hoursToFull;

    return 10000 - (bin.fillPercent ?? -1);
}

/**
 * Where the bins are and which ones need emptying first: the map beside the most urgent bins.
 */
export default function BinsOverview({ bins, weekAverages = {} }) {
    const [mapMode, setMapMode] = useState('now');
    const urgent = [...bins].sort((a, b) => urgency(a) - urgency(b)).slice(0, SHOWN);
    const viewAll = (
        <Link href="/bins" className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
            All bins →
        </Link>
    );

    return (
        <div className="grid gap-4 sm:gap-5 xl:grid-cols-3">
            <Card
                title="Bin map"
                subtitle={mapMode === 'week' ? 'Average fill over the last 7 days. Hotspots stand out.' : 'Coloured by fill level. Click a bin to open it.'}
                actions={<MapModeToggle mode={mapMode} onChange={setMapMode} />}
                className="xl:col-span-2"
            >
                <BinMap bins={bins} className="h-72 sm:h-80" mode={mapMode} averages={weekAverages} />
                <MapLegend mode={mapMode} />
            </Card>

            <Card title="Empty first" subtitle="Full now, then the soonest to fill" actions={viewAll}>
                {bins.length === 0 ? (
                    <EmptyState compact icon="trash" title="No bins have reported yet">
                        They appear here once their sensors send a reading.
                    </EmptyState>
                ) : (
                    <ul className="-my-2 divide-y divide-hairline">
                        {urgent.map((bin) => (
                            <li key={bin.id}>
                                <Link href={`/bins/${bin.id}`} className="flex items-center gap-3 rounded-md py-2.5 hover:bg-wash">
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium text-ink">{bin.name}</span>
                                        <span className="mt-0.5 flex flex-wrap items-center gap-2">
                                            {bin.online ? <OdourBadge level={bin.odourLevel} /> : <StatusBadge status="critical">Offline</StatusBadge>}
                                            <HealthBadges bin={bin} />
                                        </span>
                                        {bin.online && bin.fillLevel !== 'full' && forecastText(bin) && <span className="mt-0.5 block text-xs text-muted">{forecastText(bin)}</span>}
                                    </span>
                                    <FillBar bin={bin} className="w-20" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>
        </div>
    );
}
