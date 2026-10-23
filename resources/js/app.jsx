import '../css/app.css';

import { createInertiaApp } from '@inertiajs/react';
import { createRoot } from 'react-dom/client';

createInertiaApp({
    title: (title) => (title ? `${title} · CareLink` : 'CareLink'),
    // Each page lives in its own folder: Inertia::render('Auth/Login') -> ./Pages/Auth/Login/Index.jsx
    resolve: (name) => {
        const pages = import.meta.glob('./Pages/**/Index.jsx', { eager: true });

        return pages[`./Pages/${name}/Index.jsx`];
    },
    setup({ el, App, props }) {
        createRoot(el).render(<App {...props} />);
    },
    progress: {
        color: '#16a085',
    },
});

// Installable app + offline fallback. Only in production builds, so the dev server's hot
// reloading is never served from cache.
if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => navigator.serviceWorker.register('/sw.js'));
}
