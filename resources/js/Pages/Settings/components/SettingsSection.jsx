/**
 * A settings panel: title and description in the header, groups of setting rows in the body,
 * and a save bar that stays at the bottom of the screen while the panel is long.
 */
export default function SettingsSection({ title, description, actions, footer, children }) {
    return (
        <section className="rounded-md border border-hairline bg-surface">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-hairline px-4 py-5 sm:px-6">
                <div className="max-w-2xl">
                    <h2 className="text-base font-semibold text-ink">{title}</h2>
                    {description && <p className="mt-1 text-sm text-ink-2">{description}</p>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </header>
            <div className="divide-y divide-hairline">{children}</div>
            {footer && (
                <div className="sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-3 rounded-b-md border-t border-hairline bg-surface/95 px-4 py-3 backdrop-blur sm:px-6">
                    {footer}
                </div>
            )}
        </section>
    );
}

/**
 * Related settings under one heading.
 */
export function SettingsGroup({ title, description, children }) {
    return (
        <div className="px-4 pt-5 pb-1 sm:px-6">
            {(title || description) && (
                <div className="mb-1">
                    {title && <h3 className="text-sm font-semibold text-ink">{title}</h3>}
                    {description && <p className={`text-xs text-ink-2 ${title ? 'mt-0.5' : ''}`}>{description}</p>}
                </div>
            )}
            <div className="divide-y divide-hairline">{children}</div>
        </div>
    );
}

/**
 * One setting: what it is on the left, its control on the right, so every row lines up.
 */
export function SettingRow({ label, htmlFor, hint, error, children }) {
    return (
        <div className="grid gap-2 py-4 sm:grid-cols-[minmax(0,1fr)_20rem] sm:items-center sm:gap-8">
            <div>
                <label htmlFor={htmlFor} className="text-sm font-medium text-ink">
                    {label}
                </label>
                {hint && <p className="mt-0.5 text-xs text-ink-2">{hint}</p>}
            </div>
            <div>
                {children}
                {error && <p className="mt-1.5 text-xs text-danger-ink">{error}</p>}
            </div>
        </div>
    );
}
