/**
 * The standard content panel: optional title row with actions, then the body.
 */
export default function Card({ title, subtitle, actions, padded = true, className = '', children }) {
    return (
        <section className={`rounded-md border border-hairline bg-surface shadow-card ${className}`}>
            {(title || actions) && (
                <header className="flex flex-wrap items-start justify-between gap-3 px-4 pt-4 sm:px-5 sm:pt-5">
                    <div>
                        {title && <h2 className="text-sm font-semibold text-ink">{title}</h2>}
                        {subtitle && <p className="mt-0.5 text-xs text-ink-2">{subtitle}</p>}
                    </div>
                    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
                </header>
            )}
            <div className={padded ? 'p-4 sm:p-5' : 'pt-3'}>{children}</div>
        </section>
    );
}

export function EmptyState({ icon, title, children }) {
    return (
        <div className="flex flex-col items-center justify-center rounded-md bg-wash px-6 py-10 text-center">
            {icon}
            <p className="mt-2 text-sm font-medium text-ink">{title}</p>
            {children && <div className="mt-1 max-w-md text-sm text-muted">{children}</div>}
        </div>
    );
}
