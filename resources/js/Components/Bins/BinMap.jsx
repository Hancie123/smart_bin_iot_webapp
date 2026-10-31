import { router } from '@inertiajs/react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { FILL_LEVELS, hasLocation, heatColor } from './status';

const DEFAULT_VIEW = { center: [20, 0], zoom: 2 };

// Ground radius of each bin's glow on the hotspot map; overlapping glows build up into hotspots.
const HEAT_RADIUS_METRES = 160;

/**
 * Every located bin as a dot on an OpenStreetMap map, coloured by fill level. Hovering shows
 * the bin and its fill; clicking opens it. The view only refits when the set of bins changes,
 * so live updates never yank the map away from where someone has panned.
 *
 * With mode="week" and `averages` ({binId: percent}), bins are coloured by their average fill
 * over the last 7 days instead, each with a translucent glow so busy areas stand out.
 */
// With `fillScreen`: never shorter than this, and the space kept below the map for the card's
// and page's bottom padding.
const MIN_FILL_HEIGHT = 320;
const SPACE_BELOW = 56;

export default function BinMap({ bins, className = 'h-80', linkToBins = true, mode = 'now', averages = {}, fillScreen = false }) {
    const frame = useRef(null);
    const container = useRef(null);
    const map = useRef(null);
    const markers = useRef(null);
    const fittedFor = useRef(null);
    // Bins whose fill has already risen on screen; live updates redraw them without replaying it.
    const risen = useRef(new Set());

    useEffect(() => {
        // Mouse wheel and trackpad zoom on desktop; pinch and double-tap zoom on phones.
        map.current = L.map(container.current, {
            attributionControl: false,
            scrollWheelZoom: true,
            wheelPxPerZoomLevel: 90,
            touchZoom: true,
            doubleClickZoom: true,
            bounceAtZoomLimits: false,
        }).setView(DEFAULT_VIEW.center, DEFAULT_VIEW.zoom);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 19 }).addTo(map.current);
        markers.current = L.layerGroup().addTo(map.current);

        return () => map.current.remove();
    }, []);

    // Grow to fill the screen below the map's top edge, and follow window and layout changes.
    useEffect(() => {
        if (!fillScreen) {
            return;
        }

        const fit = () => {
            const top = frame.current.getBoundingClientRect().top + window.scrollY;
            const height = `${Math.max(MIN_FILL_HEIGHT, Math.round(window.innerHeight - top - SPACE_BELOW))}px`;

            if (frame.current.style.height !== height) {
                frame.current.style.height = height;
                map.current?.invalidateSize();
            }
        };

        fit();
        window.addEventListener('resize', fit);
        // Content above the map can change height (live updates, wrapping on rotate).
        const observer = new ResizeObserver(fit);
        observer.observe(document.body);

        return () => {
            window.removeEventListener('resize', fit);
            observer.disconnect();
        };
    }, [fillScreen]);

    const located = bins.filter(hasLocation);
    const week = mode === 'week';
    const signature = `${mode}|${located.map((b) => `${b.id}:${b.latitude}:${b.longitude}:${b.fillPercent}:${b.fillLevel}:${b.name}:${averages[b.id] ?? ''}`).join('|')}`;

    useEffect(() => {
        const style = getComputedStyle(document.documentElement);
        const muted = style.getPropertyValue('--text-muted').trim();
        const color = (bin) => {
            if (week) {
                return averages[bin.id] === undefined ? muted : heatColor(averages[bin.id]);
            }

            return bin.fillLevel ? style.getPropertyValue(FILL_LEVELS[bin.fillLevel].color.slice(4, -1)).trim() : muted;
        };
        const describe = (bin) => {
            const now = bin.fillPercent === null ? 'No fill reading' : `${bin.fillPercent}% full now`;

            return week ? `${averages[bin.id] === undefined ? 'No readings this week' : `${averages[bin.id]}% full on average this week`}<br>${now}` : now;
        };

        markers.current.clearLayers();

        if (week) {
            for (const bin of located.filter((b) => averages[b.id] !== undefined)) {
                L.circle([bin.latitude, bin.longitude], {
                    radius: HEAT_RADIUS_METRES,
                    stroke: false,
                    fillColor: heatColor(averages[bin.id]),
                    // Fuller bins glow stronger, so a cluster of busy bins reads as a hotspot.
                    fillOpacity: 0.15 + (averages[bin.id] / 100) * 0.35,
                    interactive: false,
                }).addTo(markers.current);
            }
        }

        for (const bin of located) {
            // Live: the bin's fill now. Hotspots: its average fill over the week.
            const percent = week ? (averages[bin.id] ?? null) : bin.fillPercent;
            const key = `${mode}:${bin.id}`;
            const icon = binIcon(bin, { color: color(bin), percent, rise: !risen.current.has(key), full: !week && bin.fillLevel === 'full' });
            const marker = L.marker([bin.latitude, bin.longitude], { icon, riseOnHover: true, keyboard: false })
                .bindTooltip(`<strong>${escape(bin.name)}</strong><br>${describe(bin)}`, {
                    direction: 'top',
                    offset: [0, -46],
                })
                .addTo(markers.current);

            risen.current.add(key);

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
        <div ref={frame} className={`bin-map relative isolate overflow-hidden rounded-md border border-hairline ${className}`}>
            <div ref={container} className="size-full" role="region" aria-label="Map of bins" />
            {located.length === 0 && (
                <div className="pointer-events-none absolute inset-0 z-[500] grid place-items-center bg-surface/70 text-sm text-muted">
                    No bin has reported a GPS location yet
                </div>
            )}
        </div>
    );
}

/**
 * A wheelie bin drawn in SVG, filled from the bottom up to `percent` in `color` (green, amber,
 * red; grey with no data), with the percentage underneath. The fill rises the first time the
 * bin is drawn; `full` bins pulse and rattle their lid. Offline bins are faded.
 *
 * @param {{ color: string, percent: number|null, rise: boolean, full: boolean }} options
 */
function binIcon(bin, { color, percent: value, rise, full }) {
    const percent = value === null || value === undefined ? null : Math.max(0, Math.min(100, Math.round(value)));
    // The body runs from y=13 to y=38 in the 32x40 drawing.
    const height = ((percent ?? 0) / 100) * 25;
    const body = 'M6 13H26L24.2 36.2Q24 38 22.2 38H9.8Q8 38 7.8 36.2Z';
    const classes = ['bin-pin', rise && 'bin-pin--rise', full && 'bin-pin--full', !bin.online && 'bin-pin--offline'].filter(Boolean).join(' ');

    return L.divIcon({
        className: '',
        iconSize: [44, 58],
        iconAnchor: [22, 46],
        html: `<div class="${classes}" style="--bin-color:${color}">
            ${full ? '<span class="bin-pin__pulse"></span>' : ''}
            <svg viewBox="0 0 32 40" width="34" height="42" aria-hidden="true">
                <ellipse cx="16" cy="38.6" rx="9" ry="1.6" fill="rgba(0,0,0,.25)"/>
                <defs><clipPath id="bin-clip-${bin.id}"><path d="${body}"/></clipPath></defs>
                <path d="${body}" fill="#ffffff"/>
                <g clip-path="url(#bin-clip-${bin.id})">
                    <rect class="bin-pin__level" x="0" y="${38 - height}" width="32" height="${height}" fill="${color}"/>
                    <path d="M12 16.5V34.5M16 16.5V34.5M20 16.5V34.5" stroke="rgba(0,0,0,.16)" stroke-width="1.2"/>
                </g>
                <path d="${body}" fill="none" stroke="#1a1a19" stroke-width="1.8" stroke-linejoin="round"/>
                <g class="bin-pin__lid">
                    <rect x="12" y="5" width="8" height="3" rx="1" fill="#1a1a19"/>
                    <rect x="3.5" y="8" width="25" height="4.2" rx="1.6" fill="#1a1a19"/>
                </g>
            </svg>
            <span class="bin-pin__label">${percent === null ? '—' : `${percent}%`}</span>
        </div>`,
    });
}

function escape(text) {
    return text.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}
