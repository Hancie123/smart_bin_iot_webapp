/**
 * The page's actions, right-aligned. The top bar's breadcrumb names the page, so the heading is
 * for screen readers only unless `visible` asks for the full title block (the dashboard).
 */
export default function PageHeader({ title, actions, visible = false, eyebrow, subtitle }) {
    if (visible) {
        return (
            <header className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
                <div>
                    {eyebrow && <p className="text-xs font-medium text-accent-soft-ink">{eyebrow}</p>}
                    <h1 className="text-xl leading-tight font-semibold tracking-tight text-ink">{title}</h1>
                    {subtitle && <p className="mt-1 text-[13px] text-ink-2">{subtitle}</p>}
                </div>
                {actions}
            </header>
        );
    }

    return (
        <header className={actions ? 'mb-4 flex flex-wrap items-center justify-end gap-2 sm:flex-nowrap' : undefined}>
            <h1 className="sr-only">{title}</h1>
            {actions}
        </header>
    );
}
