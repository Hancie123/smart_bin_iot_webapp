import { usePage } from '@inertiajs/react';
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import Icon from '../Icon';
import SeverityIcon from './SeverityIcon';

const ToastContext = createContext(() => {});

export const useToast = () => useContext(ToastContext);

/**
 * Toast stack for flash messages and live alerts. Flash messages from redirects show
 * automatically; anything else calls useToast()({ title, message, severity }).
 */
export default function Toaster({ children }) {
    const [toasts, setToasts] = useState([]);
    const nextId = useRef(1);
    const { flash, errors } = usePage().props;

    const push = useCallback((toast) => {
        const id = nextId.current++;
        setToasts((list) => [...list.slice(-3), { id, ...toast }]);
        setTimeout(() => setToasts((list) => list.filter((t) => t.id !== id)), toast.duration ?? 6000);
    }, []);

    useEffect(() => {
        if (flash) push({ title: flash, severity: 'good' });
    }, [flash, push]);

    // Errors that don't belong to a form field (e.g. "cannot delete yourself").
    useEffect(() => {
        const general = ['user', 'notifications', 'report'].map((key) => errors?.[key]).filter(Boolean);
        general.forEach((message) => push({ title: message, severity: 'critical' }));
    }, [errors, push]);

    return (
        <ToastContext.Provider value={push}>
            {children}
            <div className="pointer-events-none fixed inset-x-4 bottom-4 z-[60] flex flex-col items-end gap-2 sm:inset-x-auto sm:right-6 sm:bottom-6" aria-live="polite">
                {toasts.map((t) => (
                    <div key={t.id} className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-lg border border-hairline bg-surface p-3.5 shadow-lg">
                        <SeverityIcon severity={t.severity} className="mt-0.5 size-5 shrink-0" />
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-ink">{t.title}</p>
                            {t.message && <p className="mt-0.5 text-sm text-ink-2">{t.message}</p>}
                        </div>
                        <button
                            type="button"
                            onClick={() => setToasts((list) => list.filter((x) => x.id !== t.id))}
                            className="-m-1 rounded-md p-1 text-muted hover:bg-wash"
                            aria-label="Dismiss"
                        >
                            <Icon name="close" className="size-4" />
                        </button>
                    </div>
                ))}
            </div>
        </ToastContext.Provider>
    );
}
