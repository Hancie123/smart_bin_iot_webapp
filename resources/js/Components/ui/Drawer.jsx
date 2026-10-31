import { useEffect, useRef } from 'react';
import Icon from '../Icon';

/**
 * A panel that slides in from the right over the page, for lists and details that should not
 * take the page over. Full width on phones. Stays mounted so it can slide out again.
 */
export default function Drawer({ open, onClose, title, description, actions, size = 'lg', children }) {
    const panel = useRef(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    // Runs only when the drawer opens, so a re-render with a new `onClose` does not steal focus.
    useEffect(() => {
        if (!open) return;

        // A dialog opened from inside the drawer (e.g. an edit form) handles Escape itself.
        const onKey = (e) => e.key === 'Escape' && !document.querySelector('[role="dialog"][aria-modal="true"]:not([data-drawer])') && closeRef.current();
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        panel.current?.focus();

        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
        };
    }, [open]);

    return (
        <div className={`fixed inset-0 z-40 ${open ? '' : 'pointer-events-none'}`} aria-hidden={!open}>
            <div className={`absolute inset-0 bg-black/40 transition-opacity duration-200 ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
            <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-labelledby="drawer-title"
                data-drawer
                tabIndex={-1}
                inert={!open}
                className={`absolute inset-y-0 right-0 flex w-full flex-col bg-surface shadow-2xl outline-none transition-transform duration-200 motion-reduce:transition-none ${
                    { md: 'sm:max-w-md', lg: 'sm:max-w-3xl', xl: 'sm:max-w-5xl' }[size]
                } ${open ? 'translate-x-0' : 'translate-x-full'}`}
            >
                <header className="flex items-start justify-between gap-4 border-b border-hairline px-5 py-4">
                    <div className="min-w-0">
                        <h2 id="drawer-title" className="text-base font-semibold text-ink">
                            {title}
                        </h2>
                        {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                        {actions}
                        <button type="button" onClick={onClose} className="-mr-1.5 rounded-md p-1.5 text-muted hover:bg-wash hover:text-ink" aria-label="Close">
                            <Icon name="close" className="size-5" />
                        </button>
                    </div>
                </header>
                <div className="flex-1 overflow-y-auto">{children}</div>
            </div>
        </div>
    );
}
