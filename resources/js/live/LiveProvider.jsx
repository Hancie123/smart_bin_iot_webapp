import { router, usePoll } from '@inertiajs/react';
import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { useToast } from '../Components/ui/Toaster';
import { createEcho } from './echo';

const LiveContext = createContext({ connected: false, roomActivity: {}, recent: [] });

export const useLive = () => useContext(LiveContext);

const RELOAD_DEBOUNCE_MS = 3000;

/**
 * Real-time layer for the signed-in app: listens on the private `carelink` channel, refreshes
 * the current page's data when readings arrive, and surfaces new alerts as toasts and browser
 * notifications. While the socket is down, pages fall back to polling every 30 seconds.
 */
export default function LiveProvider({ children }) {
    const toast = useToast();
    const [connected, setConnected] = useState(false);
    const [roomActivity, setRoomActivity] = useState({});
    const [recent, setRecent] = useState([]);
    const reloadTimer = useRef(null);

    // Fallback polling only while there is no live connection.
    const poll = usePoll(30_000, {}, { autoStart: false });
    useEffect(() => {
        connected ? poll.stop() : poll.start();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [connected]);

    useEffect(() => {
        const echo = createEcho();
        if (!echo) return;

        const scheduleReload = () => {
            clearTimeout(reloadTimer.current);
            reloadTimer.current = setTimeout(() => router.reload({ async: true }), RELOAD_DEBOUNCE_MS);
        };

        const connection = echo.connector.pusher.connection;
        const onState = ({ current }) => setConnected(current === 'connected');
        connection.bind('state_change', onState);
        setConnected(connection.state === 'connected');

        echo.private('carelink')
            .listen('.sensor.activity', (event) => {
                const key = event.roomId ?? event.location;
                setRoomActivity((map) => ({ ...map, [key]: event }));
                setRecent((list) => [event, ...list].slice(0, 20));
                scheduleReload();
            })
            .listen('.alert.raised', (alert) => {
                toast({ title: alert.title, message: alert.message, severity: alert.severity, duration: 12000 });
                notifyDesktop(alert);
                router.reload({ async: true });
            })
            .listen('.alerts.changed', () => router.reload({ only: ['alertCount', 'openAlerts', 'alerts', 'counts'], async: true }));

        return () => {
            clearTimeout(reloadTimer.current);
            connection.unbind('state_change', onState);
            echo.leave('carelink');
            echo.disconnect();
        };
    }, [toast]);

    return <LiveContext.Provider value={{ connected, roomActivity, recent }}>{children}</LiveContext.Provider>;
}

function notifyDesktop(alert) {
    if (!('Notification' in window) || Notification.permission !== 'granted' || document.visibilityState === 'visible') {
        return;
    }

    const notification = new Notification(`CareLink: ${alert.title}`, {
        body: alert.message,
        icon: '/icons/icon-192.png',
        tag: `carelink-alert-${alert.id}`,
        requireInteraction: alert.severity === 'critical',
    });

    notification.onclick = () => {
        window.focus();
        router.visit('/alerts');
    };
}
