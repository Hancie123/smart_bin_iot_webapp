import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { truckIcon } from '../../../Trucks/components/FleetMap';

/**
 * The shift on a map: the round planned at its start (dashed, numbered stops), the GPS track
 * actually driven (solid), the bins the truck was seen stopped at (ticks), and the truck itself
 * where it is now. While the shift runs, `live` (the truck's latest broadcast position) moves
 * the truck and extends the track without refitting the view. The truck carries a label with
 * its name and its driver's.
 */
export default function ShiftMap({ planned, track, visits, truckLabel, driverName = null, live = null, running = false, className = 'h-[28rem]' }) {
    const container = useRef(null);
    const map = useRef(null);
    const driven = useRef(null);
    const truck = useRef(null);
    const color = useRef('#2a78d6');
    const labels = { truck: truckLabel ?? 'Truck', driver: driverName };

    useEffect(() => {
        // Mouse wheel and trackpad zoom on desktop; pinch and double-tap zoom on phones.
        map.current = L.map(container.current, {
            scrollWheelZoom: true,
            wheelPxPerZoomLevel: 90,
            touchZoom: true,
            doubleClickZoom: true,
            bounceAtZoomLimits: false,
        }).setView([20, 0], 2);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);

        const style = getComputedStyle(document.documentElement);
        const plannedColor = style.getPropertyValue('--text-muted').trim();
        const drivenColor = style.getPropertyValue('--series-1').trim();
        const good = style.getPropertyValue('--status-good').trim();
        color.current = drivenColor;
        const bounds = [];

        const stops = planned?.stops ?? [];
        const plannedPath = planned?.geometry?.length
            ? planned.geometry
            : [planned?.start, ...stops, planned?.end].filter(Boolean).map((p) => [p.latitude, p.longitude]);

        if (plannedPath.length > 1) {
            L.polyline(plannedPath, { color: plannedColor, weight: 3, opacity: 0.8, dashArray: '6 8' }).bindTooltip('Planned route').addTo(map.current);
            bounds.push(...plannedPath);
        }

        driven.current = L.polyline(track, { color: drivenColor, weight: 4, opacity: 0.85 }).bindTooltip('Driven').addTo(map.current);
        bounds.push(...track);

        if (track.length > 1) {
            L.circleMarker(track[0], { radius: 6, color: '#fff', weight: 2, fillColor: drivenColor, fillOpacity: 1 }).bindTooltip('Shift start').addTo(map.current);
        }

        if (track.length > 0) {
            const last = track[track.length - 1];
            const heading = track.length > 1 ? bearing(track[track.length - 2], last) : null;
            truck.current = L.marker(last, { icon: truckIcon({ color: drivenColor, heading, live: running, labels }), zIndexOffset: 1000 })
                .bindTooltip(`<strong>${escape(truckLabel ?? 'Truck')}</strong><br>${running ? 'Last reported position' : 'Where the shift ended'}`, { direction: 'top', offset: [0, -20] })
                .addTo(map.current);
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
                .addTo(map.current);
            bounds.push([stop.latitude, stop.longitude]);
        }

        // Bins visited that were not on the plan (picked up on the way).
        for (const visit of visits.filter((v) => v.latitude !== null && !stops.some((s) => s.id === v.binId))) {
            L.circleMarker([visit.latitude, visit.longitude], { radius: 7, color: '#fff', weight: 2, fillColor: good, fillOpacity: 1 })
                .bindTooltip(`${escape(visit.name)} · visited, not planned`)
                .addTo(map.current);
            bounds.push([visit.latitude, visit.longitude]);
        }

        if (bounds.length) {
            map.current.fitBounds(bounds, { padding: [32, 32], maxZoom: 17 });
        }

        return () => {
            map.current.remove();
            map.current = null;
            truck.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [planned, track, visits]);

    // Live position while the shift runs: move the truck and extend the driven line.
    useEffect(() => {
        if (!map.current || !live || live.latitude === null || live.longitude === null) {
            return;
        }

        const at = [live.latitude, live.longitude];
        const points = driven.current.getLatLngs();
        const previous = points.length ? points[points.length - 1] : null;

        if (previous && previous.lat === at[0] && previous.lng === at[1]) {
            return;
        }

        driven.current.addLatLng(at);
        const heading = live.heading ?? (previous ? bearing([previous.lat, previous.lng], at) : null);
        const label = `<strong>${escape(truckLabel ?? 'Truck')}</strong><br>Live${live.speedKmh != null ? ` · ${Math.round(live.speedKmh)} km/h` : ''}`;

        if (truck.current) {
            truck.current.setLatLng(at).setIcon(truckIcon({ color: color.current, heading, live: true, labels })).setTooltipContent(label);
        } else {
            truck.current = L.marker(at, { icon: truckIcon({ color: color.current, heading, live: true, labels }), zIndexOffset: 1000 })
                .bindTooltip(label, { direction: 'top', offset: [0, -20] })
                .addTo(map.current);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [live?.latitude, live?.longitude, live?.heading]);

    return (
        <div className="bin-map isolate overflow-hidden rounded-md border border-hairline">
            <div ref={container} className={`w-full ${className}`} role="region" aria-label="Planned route and route driven" />
        </div>
    );
}

/**
 * Compass bearing in degrees from one [lat, lng] to the next, for the truck's arrow.
 */
function bearing(from, to) {
    const rad = (d) => (d * Math.PI) / 180;
    const y = Math.sin(rad(to[1] - from[1])) * Math.cos(rad(to[0]));
    const x = Math.cos(rad(from[0])) * Math.sin(rad(to[0])) - Math.sin(rad(from[0])) * Math.cos(rad(to[0])) * Math.cos(rad(to[1] - from[1]));

    return (((Math.atan2(y, x) * 180) / Math.PI) + 360) % 360;
}

function escape(text) {
    return String(text ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
