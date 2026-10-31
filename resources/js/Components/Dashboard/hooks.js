import { router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';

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
 * Admin-configured thresholds, shared on every page.
 */
export function useSettings() {
    return usePage().props.settings;
}
