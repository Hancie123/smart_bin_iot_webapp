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
