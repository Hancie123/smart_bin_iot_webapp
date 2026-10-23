import Echo from 'laravel-echo';
import Pusher from 'pusher-js';

function xsrfToken() {
    const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);

    return match ? decodeURIComponent(match[1]) : '';
}

/**
 * Connect to Reverb. Channel auth reads the XSRF cookie at request time (rather than a token
 * captured on page load), so it keeps working after sign-in rotates the session.
 */
export function createEcho() {
    const key = import.meta.env.VITE_REVERB_APP_KEY;

    if (!key) {
        return null;
    }

    window.Pusher = Pusher;
    const secure = import.meta.env.VITE_REVERB_SCHEME === 'https';

    return new Echo({
        broadcaster: 'reverb',
        key,
        wsHost: import.meta.env.VITE_REVERB_HOST || window.location.hostname,
        wsPort: Number(import.meta.env.VITE_REVERB_PORT ?? 80),
        wssPort: Number(import.meta.env.VITE_REVERB_PORT ?? 443),
        forceTLS: secure,
        enabledTransports: ['ws', 'wss'],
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
