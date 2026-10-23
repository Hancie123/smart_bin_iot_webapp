/**
 * A settings panel: title, description and actions in a header row, then fields in a two-column grid.
 */
export default function SettingsSection({ title, description, actions, children }) {
    return (
        <section className="rounded-md border border-hairline bg-surface shadow-card">
            <header className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline px-4 py-4 sm:px-6">
                <div>
                    <h2 className="text-base font-semibold text-ink">{title}</h2>
                    {description && <p className="mt-0.5 text-xs text-ink-2">{description}</p>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </header>
            <div className="grid content-start gap-x-8 gap-y-5 p-4 sm:grid-cols-2 sm:p-6">{children}</div>
        </section>
    );
}
