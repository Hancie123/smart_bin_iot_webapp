import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import Button from '../ui/Button';
import Icon from '../Icon';
import { FillBar, WasteTypeTag, formatDistance, forecastText, mapsUrl } from './status';

/**
 * The stops of a round in driving order, readable on paper as well as on a phone. With
 * `canMark`, each stop has a button to mark the bin emptied.
 */
export default function StopList({ start, stops, returnToStart, returnMetres, canMark = false }) {
    const [marking, setMarking] = useState(null);

    const markEmptied = (bin) => {
        setMarking(bin.id);
        router.post(`/bins/${bin.id}/collections`, {}, { preserveScroll: true, onFinish: () => setMarking(null) });
    };

    return (
        <ol className="divide-y divide-hairline">
            {start && (
                <li className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-accent text-xs font-semibold text-accent-ink" aria-hidden="true">
                        ⌂
                    </span>
                    <span className="font-medium text-ink">Start at {start.label}</span>
                </li>
            )}
            {stops.map((bin) => (
                <li key={bin.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 py-3 print:break-inside-avoid">
                    <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-[var(--accent)] text-xs font-bold text-ink tabular-nums">
                        {bin.stop}
                    </span>
                    <div className="min-w-0 flex-1">
                        <p className="flex flex-wrap items-center gap-2">
                            <Link href={`/bins/${bin.id}`} className="font-medium text-ink hover:underline">
                                {bin.name}
                            </Link>
                            <span className="font-mono text-xs text-muted">{bin.code}</span>
                            <WasteTypeTag type={bin.wasteType} />
                        </p>
                        <p className="mt-0.5 text-xs text-ink-2">
                            {[bin.address, bin.zoneName, bin.legMetres ? `${formatDistance(bin.legMetres)} from the last stop` : null].filter(Boolean).join(' · ')}
                        </p>
                        {forecastText(bin) && bin.fillLevel !== 'full' && <p className="mt-0.5 text-xs text-muted">{forecastText(bin)}</p>}
                    </div>
                    <FillBar bin={bin} className="w-20" />
                    <div className="flex items-center gap-1 print:hidden">
                        <a
                            href={mapsUrl(bin)}
                            target="_blank"
                            rel="noreferrer"
                            className="grid size-9 place-items-center rounded-md text-muted hover:bg-wash hover:text-ink"
                            aria-label={`Open ${bin.name} in Google Maps`}
                        >
                            <Icon name="map" className="size-4" />
                        </a>
                        {canMark && (
                            <Button size="sm" icon="check" loading={marking === bin.id} onClick={() => markEmptied(bin)}>
                                Emptied
                            </Button>
                        )}
                    </div>
                    {/* A box to tick on the printed list. */}
                    <span className="hidden size-5 rounded border-2 border-ink print:block" aria-hidden="true" />
                </li>
            ))}
            {start && returnToStart && stops.length > 0 && (
                <li className="flex items-center gap-3 py-2.5 text-sm">
                    <span className="grid size-7 shrink-0 place-items-center rounded-md bg-accent text-xs font-semibold text-accent-ink" aria-hidden="true">
                        ⌂
                    </span>
                    <span className="font-medium text-ink">Back to {start.label}</span>
                    <span className="text-xs text-muted">{formatDistance(returnMetres)}</span>
                </li>
            )}
        </ol>
    );
}

/**
 * Buttons that open the round in Google Maps; long rounds are split into parts because
 * Google Maps links take at most nine stops.
 */
export function MapsLinks({ links }) {
    if (links.length === 0) {
        return null;
    }

    return (
        <div className="flex flex-wrap gap-2 print:hidden">
            {links.map((link, i) => (
                <a
                    key={link}
                    href={link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex h-10 items-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-accent-ink shadow-sm hover:bg-accent-hover"
                >
                    <Icon name="route" className="size-4" />
                    {links.length === 1 ? 'Open in Google Maps' : `Google Maps, part ${i + 1} of ${links.length}`}
                </a>
            ))}
        </div>
    );
}

/**
 * Straight-line distance plus a rough driving time: roads are about 1.3 times longer than the
 * straight line, at 25 km/h through town, plus 3 minutes per stop to empty the bin.
 */
export function roundSummary(totalMetres, stopCount, road = null) {
    // Road driving time from OSRM when available; otherwise straight-line distance at 25 km/h with a
    // 30% detour allowance. Either way plus 3 minutes a stop.
    const driving = road ? road.seconds / 60 : ((totalMetres * 1.3) / 1000 / 25) * 60;
    const minutes = Math.round(driving + stopCount * 3);
    const time = minutes >= 60 ? `${Math.floor(minutes / 60)} h ${minutes % 60} min` : `${minutes} min`;

    return { distance: formatDistance(road ? road.metres : totalMetres), time };
}
