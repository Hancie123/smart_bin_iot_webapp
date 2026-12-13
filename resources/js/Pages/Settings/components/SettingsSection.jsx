/**
 * The settings details area: the topic's title and description on the page, its groups as
 * titled boxes below, then the save row.
 */
export default function SettingsSection({ title, description, actions, footer, children }) {
    return (
        <div className="flex flex-col gap-6">
            <header className="flex flex-wrap items-start justify-between gap-3">
                <div className="max-w-2xl">
                    <h2 className="text-lg font-semibold text-ink">{title}</h2>
                    {description && <p className="mt-1 text-[13px] text-ink-2">{description}</p>}
                </div>
                {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
            </header>

            {children}

            {footer && <div className="flex flex-wrap items-center justify-end gap-3">{footer}</div>}
        </div>
    );
}

/**
 * A group of settings: its title above the box, the rows inside it.
 */
export function SettingsGroup({ title, description, children }) {
    return (
        <section>
            {(title || description) && (
                <div className="mb-2.5 px-0.5">
                    {title && <h3 className="text-[15px] font-semibold text-ink">{title}</h3>}
                    {description && <p className={`text-xs text-ink-2 ${title ? 'mt-0.5' : ''}`}>{description}</p>}
                </div>
            )}
            <div className="rounded-lg border border-hairline bg-surface px-5 py-5 sm:px-6">{children}</div>
        </section>
    );
}

/**
 * One setting: its name and a line on it at the left, the control at the right.
 */
export function SettingRow({ label, htmlFor, hint, error, children }) {
    return (
        <div className="grid gap-3 border-t border-[#f2f4f7] py-4 first:border-t-0 first:pt-0 last:pb-0 sm:grid-cols-[minmax(0,1fr)_300px] sm:items-center">
            <div className="min-w-0">
                <label htmlFor={htmlFor} className="text-[13px] font-semibold text-ink">
                    {label}
                </label>
                {hint && <p className="mt-0.5 text-xs text-ink-2">{hint}</p>}
            </div>
            <div className="min-w-0">
                {children}
                {error && <p className="mt-1.5 text-xs text-danger-ink">{error}</p>}
            </div>
        </div>
    );
}

/**
 * An on / off switch, at the right of its row.
 */
export function Switch({ id, checked, onChange, label }) {
    return (
        <div className="flex sm:justify-end">
            <button
                id={id}
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={label}
                onClick={() => onChange(!checked)}
                className={`relative h-[22px] w-10 shrink-0 rounded-full transition-colors ${checked ? 'bg-accent' : 'bg-[#d0d5dd]'}`}
            >
                <span className={`absolute top-[3px] left-[3px] size-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-[18px]' : ''}`} />
            </button>
        </div>
    );
}

/**
 * Pill tabs: the options side by side in a rounded grey track, the chosen one filled.
 */
export function PillTabs({ label, tabs, value, onChange, hasErrors = () => false }) {
    return (
        <div className="flex">
            <div role="tablist" aria-label={label} className="inline-flex max-w-full gap-1 overflow-x-auto rounded-full border border-[#e7e7ec] bg-[#f8f8fa] p-1.5 [scrollbar-width:none]">
                {tabs.map((tab) => {
                    const current = tab.id === value;

                    return (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            id={`tab-${tab.id}`}
                            aria-selected={current}
                            onClick={() => onChange(tab.id)}
                            className={`flex h-9 shrink-0 items-center gap-2 rounded-full px-5 text-[13px] font-semibold whitespace-nowrap transition-colors ${
                                current ? 'bg-accent text-accent-ink' : 'text-[#5b5b6b] hover:text-ink'
                            }`}
                        >
                            {tab.label}
                            {hasErrors(tab) && <span className="size-1.5 rounded-full bg-[var(--status-critical)]" title="Has errors" />}
                        </button>
                    );
                })}
            </div>
        </div>
    );
}
