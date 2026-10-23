/**
 * A settings group: description on the left on wide screens, fields in a two-column grid.
 */
export default function SettingsSection({ title, description, actions, children }) {
    return (
        <section className="grid gap-4 rounded-md border border-hairline bg-surface shadow-card p-4 sm:p-5 lg:grid-cols-[16rem_1fr] lg:gap-8">
            <header>
                <h2 className="text-sm font-semibold text-ink">{title}</h2>
                {description && <p className="mt-1 text-xs leading-relaxed text-ink-2">{description}</p>}
                {actions && <div className="mt-3">{actions}</div>}
            </header>
            <div className="grid content-start gap-4 sm:grid-cols-2">{children}</div>
        </section>
    );
}
