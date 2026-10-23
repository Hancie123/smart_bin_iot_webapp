import { router, usePoll } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import { assignSlots } from './colors';

/**
 * Refresh the page's data every 30 seconds, and report when a user-started visit (e.g. a range
 * change) is loading so the page can dim its previous render instead of flashing.
 */
export function useLiveData() {
    const [loading, setLoading] = useState(false);

    usePoll(30_000);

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
 * Colour slots from every known location, so a room keeps its colour on every page.
 */
export function useLocationSlots(sensors = [], ...series) {
    return useMemo(
        () => assignSlots([...sensors.map((s) => s.room ?? s.deviceId), ...series.flat().map((row) => row.location)]),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [sensors, ...series],
    );
}
