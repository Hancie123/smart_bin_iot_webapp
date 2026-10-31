import { useEffect, useState } from 'react';

const SERIES_SLOTS = 8;

const ROLES = [
    'surface-1',
    'text-primary',
    'text-secondary',
    'text-muted',
    'gridline',
    'baseline',
    'series-other',
    ...Array.from({ length: SERIES_SLOTS }, (_, i) => `series-${i + 1}`),
];

function readColors() {
    const style = getComputedStyle(document.documentElement);

    return Object.fromEntries(ROLES.map((role) => [role, style.getPropertyValue(`--${role}`).trim()]));
}

/**
 * Resolve the CSS colour roles to concrete values for SVG charts, re-reading them when the
 * colour scheme or data-theme changes so dark mode uses its own validated steps.
 */
export function useChartColors() {
    const [colors, setColors] = useState(readColors);

    useEffect(() => {
        const update = () => setColors(readColors());
        const media = window.matchMedia('(prefers-color-scheme: dark)');
        const observer = new MutationObserver(update);

        media.addEventListener('change', update);
        observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

        return () => {
            media.removeEventListener('change', update);
            observer.disconnect();
        };
    }, []);

    return colors;
}

/**
 * Give every location a fixed categorical slot by name, so colour follows the sensor and never
 * its rank in the current data. Past eight locations, the rest fold into "Other".
 */
export function assignSlots(locations) {
    const sorted = [...new Set(locations)].sort((a, b) => a.localeCompare(b));

    return Object.fromEntries(
        sorted.map((location, i) => [location, i < SERIES_SLOTS ? `series-${i + 1}` : 'series-other']),
    );
}

export const OTHER = 'Other';

/**
 * Map a location to the series it is drawn as: itself, or "Other" when it fell past slot eight.
 */
export function seriesFor(location, slots) {
    return slots[location] === 'series-other' ? OTHER : location;
}
