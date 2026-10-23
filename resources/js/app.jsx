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
