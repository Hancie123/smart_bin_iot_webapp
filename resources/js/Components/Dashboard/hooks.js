import { router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import { assignSlots } from './colors';

/**
 * Report when a user-started visit (e.g. a range change) is loading so the page can dim its
 * previous render instead of flashing. Live refreshes come from LiveProvider.
 */
export function useLiveData() {
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const offStart = router.on('start', (event) => event.detail.visit.method === 'get' && !event.detail.visit.async && setLoading(true));
        const offFinish = router.on('finish', () => setLoading(false));

        return () => {
            offStart();
            offFinish();
        };
    }, []);

    return loading;
}

/**
 * Admin-configured thresholds and night hours, shared on every page.
 */
export function useSettings() {
    return usePage().props.settings;
}

/**
 * Whether a local hour falls in the configured night window (which may wrap midnight).
 */
export function isNightHour(hour, settings) {
    const { night_start: start, night_end: end } = settings;

    return start > end ? hour >= start || hour < end : hour >= start && hour < end;
}

/**
 * Colour slots from every known location, so a room keeps its colour on every page.
 */
export function useLocationSlots(sensors = [], ...series) {
    return useMemo(
        () => assignSlots([...sensors.map((s) => s.room ?? s.deviceId), ...series.flat().map((row) => row.location)]),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [sensors, ...series],
    );
}
