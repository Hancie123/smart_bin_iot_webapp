import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';

/**
 * A planned collection round: the depot, each stop numbered in driving order, and straight
 * lines between them in that order (the real roads come from Google Maps).
 */
export default function RouteMap({ start, stops, returnToStart, road = null, className = 'h-96' }) {
    const container = useRef(null);
    const map = useRef(null);
    const layer = useRef(null);

    useEffect(() => {
        map.current = L.map(container.current, { scrollWheelZoom: false }).setView([20, 0], 2);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);

        return () => map.current.remove();
    }, []);

    const signature = JSON.stringify([start, returnToStart, stops.map((s) => [s.id, s.latitude, s.longitude, s.stop]), road?.geometry?.length]);

    useEffect(() => {
        const style = getComputedStyle(document.documentElement);
        const ink = style.getPropertyValue('--accent').trim() || '#0b0b0b';
        const inkText = style.getPropertyValue('--accent-ink').trim() || '#ffffff';

        layer.current.clearLayers();

        const origin = start ? [start.latitude, start.longitude] : null;
        const path = [...(origin ? [origin] : []), ...stops.map((s) => [s.latitude, s.longitude]), ...(origin && returnToStart && stops.length ? [origin] : [])];

        // The road-following line when OSRM is configured; straight dashes between stops otherwise.
        if (road?.geometry?.length > 1) {
            L.polyline(road.geometry, { color: ink, weight: 4, opacity: 0.75 }).addTo(layer.current);
        } else if (path.length > 1) {
            L.polyline(path, { color: ink, weight: 3, opacity: 0.75, dashArray: '6 6' }).addTo(layer.current);
        }

        if (origin) {
            L.marker(origin, {
                icon: L.divIcon({
                    className: '',
                    html: `<span style="display:grid;place-items:center;width:28px;height:28px;border-radius:6px;background:${ink};color:${inkText};font:600 11px system-ui;box-shadow:0 0 0 2px #fff">⌂</span>`,
                    iconSize: [28, 28],
                    iconAnchor: [14, 14],
                }),
            })
                .bindTooltip(`<strong>${escape(start.label)}</strong><br>Start${returnToStart ? ' and finish' : ''}`, { direction: 'top', offset: [0, -12] })
                .addTo(layer.current);
        }

        for (const stop of stops) {
            L.marker([stop.latitude, stop.longitude], {
                icon: L.divIcon({
                    className: '',
                    html: `<span style="display:grid;place-items:center;width:24px;height:24px;border-radius:9999px;background:#fff;color:#0b0b0b;border:2px solid ${ink};font:700 11px system-ui">${stop.stop}</span>`,
                    iconSize: [24, 24],
                    iconAnchor: [12, 12],
                }),
            })
                .bindTooltip(`<strong>${stop.stop}. ${escape(stop.name)}</strong><br>${stop.fillPercent ?? '—'}% full`, { direction: 'top', offset: [0, -10] })
                .addTo(layer.current);
        }

        if (path.length > 0) {
            map.current.fitBounds(L.latLngBounds(path), { padding: [32, 32], maxZoom: 17 });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [signature]);

    return (
        <div className={`relative isolate overflow-hidden rounded-md border border-hairline print:h-[420px] ${className}`}>
            <div ref={container} className="size-full" role="region" aria-label="Map of the collection route" />
            {stops.length === 0 && (
                <div className="pointer-events-none absolute inset-0 z-[500] grid place-items-center bg-surface/70 text-sm text-muted">No bins to collect</div>
            )}
        </div>
    );
}

function escape(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
