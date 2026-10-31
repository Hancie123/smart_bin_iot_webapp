import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef, useState } from 'react';
import { useLive } from '../../../live/LiveProvider';

const DEFAULT_VIEW = { center: [20, 0], zoom: 2 };

// A truck on shift silent for this long may have a dead phone or tracking switched off.
export const STALE_MS = 5 * 60 * 1000;

/**
 * Whether a truck on shift has stopped reporting its position.
 */
export function isStale(truck, now = Date.now()) {
    return Boolean(truck.onShift) && (!truck.positionAt || now - Date.parse(truck.positionAt) > STALE_MS);
}

/**
 * Minutes since the truck last reported, for "no signal for 12 min".
 */
export function silentMinutes(truck, now = Date.now()) {
    return truck.positionAt ? Math.round((now - Date.parse(truck.positionAt)) / 60000) : null;
}

/**
 * The current time, ticking every 30 seconds so staleness shows without new data arriving.
 */
export function useNow() {
    const [now, setNow] = useState(Date.now());

    useEffect(() => {
        const timer = setInterval(() => setNow(Date.now()), 30000);

        return () => clearInterval(timer);
    }, []);

    return now;
}

/**
 * Trucks on the road, live: each truck's marker follows the positions its driver's phone sends
 * over the socket, pointing the way it is heading, with the trail it has driven this shift.
 * Trucks off shift show greyed at their last known position. The view only refits when the
 * set of trucks changes, so live movement never yanks the map away from where someone panned.
 */
export default function FleetMap({ trucks, trails, className = 'h-96' }) {
    const container = useRef(null);
    const map = useRef(null);
    const layer = useRef(null);
    const fittedFor = useRef(null);
    const { trucks: live } = useLive();
    const now = useNow();

    useEffect(() => {
        map.current = L.map(container.current, { scrollWheelZoom: false }).setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
        }).addTo(map.current);
        layer.current = L.layerGroup().addTo(map.current);

        return () => map.current.remove();
    }, []);

    // Live socket positions win over the page's snapshot; trails grow with each live point.
    const merged = trucks.map((truck) => {
        const update = live[truck.id];

        return update && (!truck.positionAt || update.positionAt > truck.positionAt) ? { ...truck, ...update, driverName: update.driverName ?? truck.driverName } : truck;
    });
    const located = merged.filter((t) => t.latitude !== null && t.longitude !== null);

    useEffect(() => {
        const style = getComputedStyle(document.documentElement);
        const accent = style.getPropertyValue('--status-good').trim();
        const idle = style.getPropertyValue('--text-muted').trim();
        const warning = style.getPropertyValue('--status-warning').trim();

        layer.current.clearLayers();

        for (const truck of located) {
            const trail = [...(trails[truck.id] ?? [])];
            const last = trail[trail.length - 1];
            if (truck.onShift && (!last || last[0] !== truck.latitude || last[1] !== truck.longitude)) {
                trail.push([truck.latitude, truck.longitude]);
            }

            const stale = isStale(truck, now);

            if (truck.onShift && trail.length > 1) {
                L.polyline(trail, { color: accent, weight: 4, opacity: 0.55 }).addTo(layer.current);
            }

            L.marker([truck.latitude, truck.longitude], { icon: truckIcon(truck, stale ? idle : truck.onShift ? accent : idle, stale ? warning : null), zIndexOffset: truck.onShift ? 1000 : 0 })
                .bindTooltip(
                    `<strong>${escape(truck.name)}</strong> · ${escape(truck.plate)}<br>${escape(truck.driverName ?? 'No driver')}${
                        stale
                            ? ` · <strong>no signal for ${silentMinutes(truck, now) ?? '?'} min</strong>`
                            : truck.onShift
                              ? ` · ${truck.speedKmh === null ? 'speed unknown' : `${Math.round(truck.speedKmh)} km/h`}`
                              : ' · off shift'
                    }`,
                    { direction: 'top', offset: [0, -14] },
                )
                .addTo(layer.current);
        }

        const ids = located.map((t) => t.id).join(',');
        if (fittedFor.current !== ids && located.length > 0) {
            fittedFor.current = ids;
            map.current.fitBounds(L.latLngBounds(located.map((t) => [t.latitude, t.longitude])), { padding: [40, 40], maxZoom: 16 });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [JSON.stringify(located.map((t) => [t.id, t.latitude, t.longitude, t.heading, t.onShift, t.speedKmh, t.driverName, isStale(t, now)])), trails]);

    return (
        <div className="bin-map relative isolate overflow-hidden rounded-md border border-hairline">
            <div ref={container} className={`w-full ${className}`} role="region" aria-label="Live map of trucks" />
            {located.length === 0 && (
                <div className="pointer-events-none absolute inset-0 z-[500] grid place-items-center bg-surface/70 px-6 text-center text-sm text-muted">
                    No truck has sent a position yet. Positions appear once a driver starts a shift in the app.
                </div>
            )}
        </div>
    );
}

/**
 * A round badge with an arrow pointing the way the truck is heading (a dot when unknown).
 * A stale truck gets a warning-coloured ring.
 */
function truckIcon(truck, color, ring = null) {
    const arrow =
        truck.heading === null || truck.heading === undefined
            ? '<circle cx="12" cy="12" r="3.5" fill="#fff"/>'
            : `<path d="M12 5l5 12-5-3-5 3z" fill="#fff" transform="rotate(${truck.heading} 12 12)"/>`;

    return L.divIcon({
        className: '',
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        html: `<svg viewBox="0 0 24 24" width="28" height="28" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="${color}" stroke="${ring ?? '#fff'}" stroke-width="${ring ? 3 : 2}"/>${arrow}</svg>`,
    });
}

function escape(text) {
    return String(text).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
