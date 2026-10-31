import { PATHS } from '../Icon';

/**
 * The standard content panel: optional title row with actions, then the body.
 */
export default function Card({ title, subtitle, actions, padded = true, className = '', children }) {
    return (
        <section className={`rounded-md border border-hairline bg-surface ${className}`}>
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

/**
 * A friendly "nothing here" block: an illustration built from the app's icons, a title and a
 * hint, plus an optional action. `variant` "search" is for filters that match nothing, and
 * "done" for an all-clear; `compact` fits it inside cards and drawers. `plain` drops the
 * shaded box when it already sits inside a panel.
 */
export function EmptyState({ icon = 'list', variant = 'empty', title, children, action, compact = false, plain = false }) {
    return (
        <div
            className={`flex flex-col items-center justify-center text-center ${plain ? '' : 'rounded-md bg-wash'} ${compact ? 'px-4 py-6' : 'px-6 py-10'}`}
        >
            <EmptyIllustration icon={icon} variant={variant} className={compact ? 'h-20 w-auto' : 'h-32 w-auto'} />
            <p className={`font-semibold text-ink ${compact ? 'mt-2 text-sm' : 'mt-4 text-base'}`}>{title}</p>
            {children && <div className={`mt-1 max-w-md text-muted ${compact ? 'text-xs' : 'text-sm'}`}>{children}</div>}
            {action && <div className="mt-4">{action}</div>}
        </div>
    );
}

function EmptyIllustration({ icon, variant, className }) {
    return (
        <svg viewBox="0 0 200 140" className={className} aria-hidden="true" fill="none" strokeLinecap="round" strokeLinejoin="round">
            <circle cx="100" cy="68" r="56" fill="var(--accent-soft)" />
            <ellipse cx="100" cy="124" rx="44" ry="5" fill="var(--gridline)" />

            {/* Sparkles around the card. */}
            <path d="M38 34v10M33 39h10" stroke="var(--baseline)" strokeWidth="2" />
            <path d="M166 86v8M162 90h8" stroke="var(--baseline)" strokeWidth="2" />
            <circle cx="160" cy="30" r="3.5" stroke="var(--baseline)" strokeWidth="2" />
            <circle cx="34" cy="98" r="2.5" fill="var(--baseline)" />

            <g className="empty-float">
                <rect
                    x="64"
                    y="30"
                    width="72"
                    height="84"
                    rx="10"
                    fill="var(--surface-1)"
                    stroke="var(--baseline)"
                    strokeWidth="2"
                    strokeDasharray={variant === 'empty' ? '5 5' : undefined}
                />
                <g transform="translate(84 44) scale(1.333)" stroke="var(--text-primary)" strokeWidth="1.5">
                    <path d={PATHS[icon] ?? PATHS.list} />
                </g>
                <rect x="80" y="88" width="40" height="5" rx="2.5" fill="var(--gridline)" />
                <rect x="87" y="98" width="26" height="5" rx="2.5" fill="var(--gridline)" />

                {variant === 'search' && (
                    <g>
                        <circle cx="134" cy="92" r="15" fill="var(--surface-1)" stroke="var(--text-primary)" strokeWidth="4" />
                        <path d="M145 103l11 11" stroke="var(--text-primary)" strokeWidth="5" />
                        <path d="M129 87l10 10M139 87l-10 10" stroke="var(--text-muted)" strokeWidth="2.5" />
                    </g>
                )}

                {variant === 'done' && (
                    <g>
                        <circle cx="134" cy="34" r="14" fill="var(--status-good)" stroke="var(--surface-1)" strokeWidth="3" />
                        <path d="M127.5 34.5l4.5 4.5 8.5-9" stroke="#fff" strokeWidth="3" />
                    </g>
                )}
            </g>
        </svg>
    );
}
