import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';

/**
 * The shift on a map: the round planned at its start (dashed, numbered stops), the GPS track
 * actually driven (solid), and the bins the truck was seen stopped at (ticks).
 */
export default function ShiftMap({ planned, track, visits, className = 'h-[28rem]' }) {
    const container = useRef(null);

    useEffect(() => {
        const map = L.map(container.current, { scrollWheelZoom: false }).setView([20, 0], 2);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map);

        const style = getComputedStyle(document.documentElement);
        const plannedColor = style.getPropertyValue('--text-muted').trim();
        const drivenColor = style.getPropertyValue('--series-1').trim();
        const good = style.getPropertyValue('--status-good').trim();
        const bounds = [];

        const stops = planned?.stops ?? [];
        const plannedPath = planned?.geometry?.length
            ? planned.geometry
            : [planned?.start, ...stops, planned?.end].filter(Boolean).map((p) => [p.latitude, p.longitude]);

        if (plannedPath.length > 1) {
            L.polyline(plannedPath, { color: plannedColor, weight: 3, opacity: 0.8, dashArray: '6 8' }).bindTooltip('Planned route').addTo(map);
            bounds.push(...plannedPath);
        }

        if (track.length > 1) {
            L.polyline(track, { color: drivenColor, weight: 4, opacity: 0.85 }).bindTooltip('Driven').addTo(map);
            bounds.push(...track);
            L.circleMarker(track[0], { radius: 6, color: '#fff', weight: 2, fillColor: drivenColor, fillOpacity: 1 }).bindTooltip('Shift start').addTo(map);
            L.circleMarker(track[track.length - 1], { radius: 6, color: drivenColor, weight: 3, fillColor: '#fff', fillOpacity: 1 }).bindTooltip('Last position').addTo(map);
        }

        const visited = new Set(visits.map((v) => v.binId));

        for (const stop of stops) {
            const hit = visited.has(stop.id);
            L.marker([stop.latitude, stop.longitude], {
                icon: L.divIcon({
                    className: '',
                    iconSize: [24, 24],
                    iconAnchor: [12, 12],
                    html: `<div style="display:grid;place-items:center;width:24px;height:24px;border-radius:12px;font:600 11px system-ui;color:#fff;border:2px solid #fff;box-shadow:0 1px 3px rgba(0,0,0,.35);background:${hit ? good : plannedColor}">${hit ? '✓' : stop.stop}</div>`,
                }),
            })
                .bindTooltip(`${stop.stop}. ${escape(stop.name)}${hit ? ' · visited' : ' · not visited'}`)
                .addTo(map);
            bounds.push([stop.latitude, stop.longitude]);
        }

        // Bins visited that were not on the plan (picked up on the way).
        for (const visit of visits.filter((v) => v.latitude !== null && !stops.some((s) => s.id === v.binId))) {
            L.circleMarker([visit.latitude, visit.longitude], { radius: 7, color: '#fff', weight: 2, fillColor: good, fillOpacity: 1 })
                .bindTooltip(`${escape(visit.name)} · visited, not planned`)
                .addTo(map);
            bounds.push([visit.latitude, visit.longitude]);
        }

        if (bounds.length) {
            map.fitBounds(bounds, { padding: [32, 32], maxZoom: 17 });
        }

        return () => map.remove();
    }, [planned, track, visits]);

    return (
        <div className="bin-map isolate overflow-hidden rounded-md border border-hairline">
            <div ref={container} className={`w-full ${className}`} role="region" aria-label="Planned route and route driven" />
        </div>
    );
}

function escape(text) {
    return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
