import { useEffect, useRef } from 'react';
import Icon from '../Icon';

/**
 * Accessible dialog: full-height sheet on phones, centred panel on larger screens.
 */
export default function Modal({ open, onClose, title, description, footer, size = 'md', children }) {
    const panel = useRef(null);
    const closeRef = useRef(onClose);
    closeRef.current = onClose;

    // Runs only when the dialog opens: parents re-render (live updates, clocks) with a new
    // `onClose` each time, and re-focusing the first field then would pull the cursor away.
    useEffect(() => {
        if (!open) return;

        const onKey = (e) => e.key === 'Escape' && closeRef.current();
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        panel.current?.querySelector('input, select, textarea, button')?.focus();

        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
        };
    }, [open]);

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
            <div className="absolute inset-0 bg-black/40" onClick={onClose} />
            <div
                ref={panel}
                role="dialog"
                aria-modal="true"
                aria-labelledby="modal-title"
                className={`relative flex max-h-[92vh] w-full flex-col rounded-t-lg bg-surface shadow-xl sm:rounded-lg ${size === 'lg' ? 'sm:max-w-3xl' : 'sm:max-w-lg'}`}
            >
                <header className="flex items-start justify-between gap-4 border-b border-hairline px-5 py-4">
                    <div>
                        <h2 id="modal-title" className="text-base font-semibold text-ink">
                            {title}
                        </h2>
                        {description && <p className="mt-0.5 text-sm text-ink-2">{description}</p>}
                    </div>
                    <button type="button" onClick={onClose} className="-mr-1.5 rounded-md p-1.5 text-muted hover:bg-wash hover:text-ink" aria-label="Close">
                        <Icon name="close" className="size-5" />
                    </button>
                </header>
                <div className="overflow-y-auto px-5 py-5">{children}</div>
                {footer && <footer className="flex flex-wrap justify-end gap-2 border-t border-hairline px-5 py-3">{footer}</footer>}
            </div>
        </div>
    );
}
