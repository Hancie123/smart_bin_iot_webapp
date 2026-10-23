/**
 * CareLink mark: a heart carrying a pulse line.
 */
export default function Logo({ className = '', withText = true, inverted = false }) {
    return (
        <span className={`inline-flex items-center gap-2.5 ${className}`}>
            <span
                className={`grid size-9 place-items-center rounded-lg ${
                    inverted ? 'bg-white/15 text-white ring-1 ring-white/25' : 'bg-accent text-accent-ink'
                }`}
            >
                <svg viewBox="0 0 24 24" className="size-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78L12 21.23l8.84-8.84a5.5 5.5 0 0 0 0-7.78z" />
                    <path d="M3.5 12h4l1.5-3 3 6 1.5-3h7" />
                </svg>
            </span>
            {withText && (
                <span className={`text-lg font-semibold tracking-tight ${inverted ? 'text-white' : 'text-ink'}`}>
                    CareLink
                </span>
            )}
        </span>
    );
}
