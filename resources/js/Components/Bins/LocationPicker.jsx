import { Map as MapLibreMap, Marker, NavigationControl, setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useRef, useState } from 'react';
import Button from '../ui/Button';

// MapLibre looks for its worker next to its own file, which bundling moves; point it at the copy Vite emits.
setWorkerUrl(workerUrl);

// OpenFreeMap's colourful "Liberty" vector style: roads, parks, water and buildings in colour,
// with clear street labels. Free, no API key.
const STYLE = 'https://tiles.openfreemap.org/styles/liberty';
const WORLD = { center: [0, 20], zoom: 1.5 };
const CLOSE_ZOOM = 17;

const round = (value) => Math.round(value * 1e6) / 1e6;
const isSet = (value) => value !== '' && value !== null && value !== undefined && !Number.isNaN(Number(value));

function pinElement() {
    const element = document.createElement('div');
    element.style.cursor = 'grab';
    element.innerHTML = `<svg viewBox="0 0 30 40" width="30" height="40" style="display:block;filter:drop-shadow(0 2px 2px rgba(0,0,0,.35))">
        <path d="M15 1C7.3 1 1 7.1 1 14.7 1 25 15 39 15 39s14-14 14-24.3C29 7.1 22.7 1 15 1z" fill="#0b0b0b" stroke="#fff" stroke-width="2"/>
        <circle cx="15" cy="14.5" r="5" fill="#fff"/>
    </svg>`;

    return element;
}

/**
 * Pick a position on a MapLibre vector map: click the map or drag the pin, and `onChange` gets
 * the new latitude and longitude. Opens on the given position, or on the user's current
 * location when there is none yet. Typing coordinates elsewhere moves the pin.
 */
export default function LocationPicker({ latitude, longitude, onChange, className = 'h-80 sm:h-96' }) {
    const container = useRef(null);
    const map = useRef(null);
    const pin = useRef(null);
    const changeRef = useRef(onChange);
    changeRef.current = onChange;
    const [locating, setLocating] = useState(false);
    const [locateError, setLocateError] = useState(null);

    const place = (lat, lng, { emit = true, fly = false } = {}) => {
        if (pin.current) {
            pin.current.setLngLat([lng, lat]);
        } else {
            pin.current = new Marker({ element: pinElement(), anchor: 'bottom', draggable: true }).setLngLat([lng, lat]).addTo(map.current);
            pin.current.on('dragend', () => {
                const { lat: newLat, lng: newLng } = pin.current.getLngLat();
                changeRef.current(round(newLat), round(newLng));
            });
        }

        if (fly) {
            map.current.flyTo({ center: [lng, lat], zoom: Math.max(map.current.getZoom(), CLOSE_ZOOM), speed: 1.6 });
        }

        if (emit) {
            changeRef.current(round(lat), round(lng));
        }
    };

    const locate = () => {
        if (!navigator.geolocation) {
            setLocateError('This browser cannot share its location.');
            return;
        }

        setLocating(true);
        setLocateError(null);
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => {
                setLocating(false);
                place(coords.latitude, coords.longitude, { fly: true });
            },
            (error) => {
                setLocating(false);
                setLocateError(error.code === error.PERMISSION_DENIED ? 'Location access was blocked. Allow it in the browser, or click the map.' : 'Could not find your location. Click the map instead.');
            },
            { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 },
        );
    };

    useEffect(() => {
        const start = isSet(latitude) && isSet(longitude) ? { center: [Number(longitude), Number(latitude)], zoom: CLOSE_ZOOM } : WORLD;

        map.current = new MapLibreMap({ container: container.current, style: STYLE, ...start, attributionControl: { compact: true } });
        map.current.addControl(new NavigationControl({ visualizePitch: true }), 'bottom-right');
        map.current.getCanvas().style.cursor = 'crosshair';
        map.current.on('click', (e) => place(e.lngLat.lat, e.lngLat.lng));

        // The map mounts inside a dialog that is still laying out, and the dialog can change size;
        // redraw whenever the box does, so the map always fills it.
        const observer = new ResizeObserver(() => map.current?.resize());
        observer.observe(container.current);

        if (isSet(latitude) && isSet(longitude)) {
            place(Number(latitude), Number(longitude), { emit: false });
        } else {
            locate();
        }

        return () => {
            observer.disconnect();
            map.current.remove();
            map.current = null;
            pin.current = null;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // Coordinates typed into the form move the pin.
    useEffect(() => {
        if (!map.current || !isSet(latitude) || !isSet(longitude)) {
            return;
        }

        const current = pin.current?.getLngLat();
        if (!current || round(current.lat) !== round(Number(latitude)) || round(current.lng) !== round(Number(longitude))) {
            place(Number(latitude), Number(longitude), { emit: false });
            map.current.easeTo({ center: [Number(longitude), Number(latitude)] });
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [latitude, longitude]);

    return (
        <div className="overflow-hidden rounded-md border border-hairline">
            <div className="relative">
                <div ref={container} className={`${className} w-full bg-wash`} />
                <div className="absolute top-2 right-2">
                    <Button type="button" size="sm" variant="secondary" icon="map" loading={locating} onClick={locate} className="shadow-sm">
                        My location
                    </Button>
                </div>
            </div>
            <p className="border-t border-hairline bg-surface px-3 py-2 text-xs text-muted">
                {locateError ?? 'Click the map or drag the pin to where the bin stands. The coordinates fill in as you move it.'}
            </p>
        </div>
    );
}
