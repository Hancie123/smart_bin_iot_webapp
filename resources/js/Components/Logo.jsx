/**
 * Smart Bin mark: a lidded waste bin.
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
                    <path d="M3 6h18M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2m3 0v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6M10 11v6M14 11v6" />
                </svg>
            </span>
            {withText && (
                <span className={`text-lg font-semibold tracking-tight ${inverted ? 'text-white' : 'text-ink'}`}>
                    Smart Bin
                </span>
            )}
        </span>
    );
}
