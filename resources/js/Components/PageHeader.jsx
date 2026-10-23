export default function PageHeader({ eyebrow, title, subtitle, actions }) {
    return (
        <header className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
            <div>
                {eyebrow && <p className="text-sm font-medium text-accent-soft-ink">{eyebrow}</p>}
                <h1 className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-3xl">{title}</h1>
                {subtitle && <p className="mt-1 text-sm text-ink-2">{subtitle}</p>}
            </div>
            {actions}
        </header>
    );
}
