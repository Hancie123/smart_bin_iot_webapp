/**
 * Shape + colour for a status, so severity never relies on colour alone:
 * circle-check (good), info circle (info), triangle (warning), circle-cross (critical).
 */
export default function SeverityIcon({ severity, className = 'size-4' }) {
    if (severity === 'good') {
        return (
            <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
                <circle cx="8" cy="8" r="7" fill="var(--status-good)" />
                <path d="M5 8.2l2 2 4-4.2" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
        );
    }

    if (severity === 'warning') {
        return (
            <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
                <path d="M8 1.5l7 12.5H1z" fill="var(--status-warning)" />
                <path d="M8 6v3.5" stroke="#0b0b0b" strokeWidth="1.6" strokeLinecap="round" />
                <circle cx="8" cy="11.8" r="0.9" fill="#0b0b0b" />
            </svg>
        );
    }

    if (severity === 'critical') {
        return (
            <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
                <circle cx="8" cy="8" r="7" fill="var(--status-critical)" />
                <path d="M8 4.5v4.2" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
                <circle cx="8" cy="11.3" r="1" fill="#fff" />
            </svg>
        );
    }

    return (
        <svg viewBox="0 0 16 16" className={className} aria-hidden="true">
            <circle cx="8" cy="8" r="7" fill="none" stroke="var(--text-muted)" strokeWidth="1.5" />
            <path d="M8 7.2v4" stroke="var(--text-secondary)" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="8" cy="4.9" r="0.95" fill="var(--text-secondary)" />
        </svg>
    );
}

export const SEVERITY_LABELS = { critical: 'Critical', warning: 'Warning', info: 'Info' };
