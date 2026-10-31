import { router } from '@inertiajs/react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { FILL_LEVELS, hasLocation } from './status';

const DEFAULT_VIEW = { center: [20, 0], zoom: 2 };

/**
 * Every located bin as a dot on an OpenStreetMap map, coloured by fill level. Hovering shows
 * the bin and its fill; clicking opens it. The view only refits when the set of bins changes,
 * so live updates never yank the map away from where someone has panned.
 */
export default function BinMap({ bins, className = 'h-80', linkToBins = true }) {
    const container = useRef(null);
    const map = useRef(null);
    const markers = useRef(null);
    const fittedFor = useRef(null);

    useEffect(() => {
        map.current = L.map(container.current, { scrollWheelZoom: false, attributionControl: true }).setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);
        markers.current = L.layerGroup().addTo(map.current);

        return () => map.current.remove();
    }, []);

    const located = bins.filter(hasLocation);
    const signature = located.map((b) => `${b.id}:${b.latitude}:${b.longitude}:${b.fillPercent}:${b.fillLevel}:${b.name}`).join('|');

    useEffect(() => {
        const style = getComputedStyle(document.documentElement);
        const color = (bin) => {
            const variable = bin.fillLevel ? FILL_LEVELS[bin.fillLevel].color : 'var(--text-muted)';

            return style.getPropertyValue(variable.slice(4, -1)).trim();
        };

        markers.current.clearLayers();

        for (const bin of located) {
            const marker = L.circleMarker([bin.latitude, bin.longitude], {
                radius: 9,
                color: '#ffffff',
                weight: 2,
                fillColor: color(bin),
                fillOpacity: 1,
            })
                .bindTooltip(`<strong>${escape(bin.name)}</strong><br>${bin.fillPercent === null ? 'No fill reading' : `${bin.fillPercent}% full`}`, {
                    direction: 'top',
                    offset: [0, -8],
                })
                .addTo(markers.current);

            if (linkToBins) {
                marker.on('click', () => router.visit(`/bins/${bin.id}`));
            }
        }

        const ids = located.map((b) => b.id).join(',');
        if (fittedFor.current !== ids && located.length > 0) {
            fittedFor.current = ids;
            const bounds = L.latLngBounds(located.map((b) => [b.latitude, b.longitude]));
            map.current.fitBounds(bounds, { padding: [32, 32], maxZoom: 17 });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [signature]);

    return (
        <div className={`bin-map relative isolate overflow-hidden rounded-md border border-hairline ${className}`}>
            <div ref={container} className="size-full" role="region" aria-label="Map of bins" />
            {located.length === 0 && (
                <div className="pointer-events-none absolute inset-0 z-[500] grid place-items-center bg-surface/70 text-sm text-muted">
                    No bin has reported a GPS location yet
                </div>
            )}
        </div>
    );
}

function escape(text) {
    return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
