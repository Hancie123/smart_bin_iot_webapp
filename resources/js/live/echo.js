import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

function xsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : '';
}

/**
 * The socket server: Pusher Channels when VITE_PUSHER_APP_KEY is set (shared hosting, where a
 * Reverb process can't run), otherwise a self-hosted Reverb server.
 */
function connection() {
    const pusherKey = import.meta.env.VITE_PUSHER_APP_KEY;
    if (pusherKey) {
        return { broadcaster: 'pusher', key: pusherKey, cluster: import.meta.env.VITE_PUSHER_APP_CLUSTER, forceTLS: true };
    }

    const reverbKey = import.meta.env.VITE_REVERB_APP_KEY;
    if (!reverbKey) {
        return null;
    }

    return {
        broadcaster: 'reverb',
        key: reverbKey,
        wsHost: import.meta.env.VITE_REVERB_HOST || window.location.hostname,
        wsPort: Number(import.meta.env.VITE_REVERB_PORT ?? 80),
        wssPort: Number(import.meta.env.VITE_REVERB_PORT ?? 443),
        forceTLS: import.meta.env.VITE_REVERB_SCHEME === 'https',
        enabledTransports: ['ws', 'wss'],
    };
}

/**
 * Connect to the socket server. Channel auth reads the XSRF cookie at request time (rather
 * than a token captured on page load), so it keeps working after sign-in rotates the session.
 */
export function createEcho() {
    const options = connection();

    if (!options) {
        return null;
    }

    window.Pusher = Pusher;

    return new Echo({
        ...options,
        authorizer: (channel) => ({
            authorize: (socketId, callback) => {
                fetch('/broadcasting/auth', {
                    method: 'POST',
                    credentials: 'same-origin',
                    headers: {
                        Accept: 'application/json',
                        'Content-Type': 'application/json',
                        'X-XSRF-TOKEN': xsrfToken(),
                    },
                    body: JSON.stringify({ socket_id: socketId, channel_name: channel.name }),
                })
                    .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`Auth failed: ${response.status}`))))
                    .then((data) => callback(null, data))
                    .catch((error) => callback(error, null));
            },
        }),
    });
}
