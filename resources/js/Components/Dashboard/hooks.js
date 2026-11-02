import { router, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';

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

/**
 * Grow an element to fill the screen below its top edge, never shorter than `min` pixels,
 * leaving `spaceBelow` for the padding under it. Follows window resizes and layout changes
 * above it. `onResize` runs after the height changes, so a map can redraw at its new size.
 */
export function useFillScreen(ref, { enabled = true, min = 320, spaceBelow = 56, onResize } = {}) {
    const resizeRef = useRef(onResize);
    resizeRef.current = onResize;

    useEffect(() => {
        if (!enabled || !ref.current) {
            return;
        }

        const fit = () => {
            if (!ref.current) {
                return;
            }

            const top = ref.current.getBoundingClientRect().top + window.scrollY;
            const height = `${Math.max(min, Math.round(window.innerHeight - top - spaceBelow))}px`;

            if (ref.current.style.height !== height) {
                ref.current.style.height = height;
                resizeRef.current?.();
            }
        };

        fit();
        window.addEventListener('resize', fit);
        // Content above can change height (live updates, wrapping when a phone rotates).
        const observer = new ResizeObserver(fit);
        observer.observe(document.body);

        return () => {
            window.removeEventListener('resize', fit);
            observer.disconnect();
        };
    }, [ref, enabled, min, spaceBelow]);
}
