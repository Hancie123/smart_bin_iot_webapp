import { router, usePage } from '@inertiajs/react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useToast } from '../Components/ui/Toaster';
import { createEcho } from './echo';

const LiveContext = createContext({ connected: false, recent: [], trucks: {} });

export const useLive = () => useContext(LiveContext);

// Page data (charts, tiles) refreshes at most this often, matching the DHT22's 3-second publish rate.
export const REFRESH_MS = 3000;

// Props that change when a bin reports, per page. Only these are reloaded, so forecasts' week
// averages, zones and the like are not rebuilt for every open tab on every reading. Pages not
// listed only refresh the collector status.
const ROUND = ['stops', 'unlocated', 'deferred', 'totalMetres', 'returnMetres', 'mapsLinks', 'road'];
const READING_PROPS = {
    Dashboard: ['generatedAt', 'bins'],
    Bins: ['generatedAt', 'bins'],
    'Bins/Show': ['generatedAt', 'bin', 'sensors', 'history', 'collections'],
    Devices: ['generatedAt', 'devices', 'bins', 'binsWithoutDevice', 'pendingDevices', 'rejectedDevices', 'selected'],
    Routes: ROUND,
    Today: [...ROUND, 'emptied'],
};
// Pages that list shifts reload when one starts or ends.
const FLEET_PROPS = { Drivers: ['generatedAt', 'drivers', 'trucks'], Trucks: ['generatedAt', 'trucks', 'trails'] };
// Incidents and bin reports raise alerts, so their pages and badges refresh with the alerts.
const ALERT_PROPS = ['alertCount', 'openAlerts', 'alerts', 'counts', 'incidents', 'openIncidents', 'reports', 'openReports'];
const MESSAGE_PROPS = ['unreadMessages', 'conversations', 'messages'];

/**
 * Real-time layer for the signed-in app: listens on the private `smart_bin` channel, refreshes
 * the current page's changing data when readings arrive, and surfaces new alerts as toasts and
 * browser notifications. While the socket is down, pages fall back to polling at the same interval.
 */
export default function LiveProvider({ children }) {
    const toast = useToast();
    const { component } = usePage();
    const [connected, setConnected] = useState(false);
    const [recent, setRecent] = useState([]);
    // Latest position of each truck on shift, by truck id, straight from the socket.
    const [trucks, setTrucks] = useState({});
    const reloadTimer = useRef(null);
    const lastReload = useRef(0);
    const pageComponent = useRef(component);
    pageComponent.current = component;

    // Fallback polling only while there is no live connection.
    useEffect(() => {
        if (connected) return;

        const timer = setInterval(() => reloadReadings(pageComponent.current), REFRESH_MS);
        return () => clearInterval(timer);
    }, [connected]);

    useEffect(() => {
        const echo = createEcho();
        if (!echo) return;

        // Throttle, not debounce: with a reading every few seconds a debounce would never fire.
        const scheduleReload = () => {
            if (reloadTimer.current) return;

            const wait = Math.max(0, lastReload.current + REFRESH_MS - Date.now());
            reloadTimer.current = setTimeout(() => {
                reloadTimer.current = null;
                lastReload.current = Date.now();
                reloadReadings(pageComponent.current);
            }, wait);
        };

        const connection = echo.connector.pusher.connection;
        const onState = ({ current }) => setConnected(current === 'connected');
        connection.bind('state_change', onState);
        setConnected(connection.state === 'connected');

        echo.private('smart_bin')
            .listen('.bin.activity', (event) => {
                setRecent((list) => [event, ...list].slice(0, 20));
                scheduleReload();
            })
            .listen('.alert.raised', (alert) => {
                toast({ title: alert.title, message: alert.message, severity: alert.severity, duration: 12000 });
                notifyDesktop(alert);
                router.reload({ only: ALERT_PROPS, async: true });
            })
            .listen('.alerts.changed', () => router.reload({ only: ALERT_PROPS, async: true }))
            .listen('.driver.message', (message) => {
                if (pageComponent.current !== 'Dispatch') {
                    toast({ title: `Message from ${message.sender ?? 'a driver'}`, message: message.body, severity: 'info', duration: 8000 });
                }
                router.reload({ only: MESSAGE_PROPS, async: true });
            })
            .listen('.truck.moved', (truck) => setTrucks((map) => ({ ...map, [truck.id]: truck })))
            .listen('.fleet.changed', () => FLEET_PROPS[pageComponent.current] && router.reload({ only: FLEET_PROPS[pageComponent.current], async: true }));

        return () => {
            clearTimeout(reloadTimer.current);
            connection.unbind('state_change', onState);
            echo.leave('smart_bin');
            echo.disconnect();
        };
    }, [toast]);

    return <LiveContext.Provider value={{ connected, recent, trucks }}>{children}</LiveContext.Provider>;
}

function reloadReadings(component) {
    router.reload({ only: [...(READING_PROPS[component] ?? []), 'collector'], async: true });
}

function notifyDesktop(alert) {
    if (!('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') {
        return;
    }

    const notification = new Notification(`Smart Bin: ${alert.title}`, {
        body: alert.message,
        icon: '/icons/icon-192.png',
        tag: `smart-bin-alert-${alert.id}`,
        requireInteraction: alert.severity === 'critical',
    });

    notification.onclick = () => {
        window.focus();
        router.visit('/alerts');
    };
}
