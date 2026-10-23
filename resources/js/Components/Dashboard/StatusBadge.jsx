const STATUS = {
    good: { color: 'var(--status-good)', icon: CheckIcon },
    warning: { color: 'var(--status-warning)', icon: AlertIcon },
    critical: { color: 'var(--status-critical)', icon: CrossIcon },
    neutral: { color: 'var(--text-muted)', icon: DotIcon },
};

/**
 * Status always ships as icon + label; the colour never carries the meaning alone.
 */
export default function StatusBadge({ status, children }) {
    const { color, icon: Icon } = STATUS[status];

    return (
        <span className="inline-flex items-center gap-1 text-xs font-medium text-ink-2">
            <Icon color={color} />
            {children}
        </span>
    );
}

function DotIcon({ color }) {
    return (
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
            <circle cx="8" cy="8" r="6" fill="none" stroke={color} strokeWidth="2" />
        </svg>
    );
}

function CheckIcon({ color }) {
    return (
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
            <circle cx="8" cy="8" r="7" fill={color} />
            <path d="M5 8.2l2 2 4-4.2" fill="none" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
    );
}

function AlertIcon({ color }) {
    return (
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
            <path d="M8 1.5l7 12.5H1z" fill={color} />
            <path d="M8 6v3.5" stroke="#0b0b0b" strokeWidth="1.6" strokeLinecap="round" />
            <circle cx="8" cy="11.8" r="0.9" fill="#0b0b0b" />
        </svg>
    );
}

function CrossIcon({ color }) {
    return (
        <svg viewBox="0 0 16 16" className="size-3.5" aria-hidden="true">
            <circle cx="8" cy="8" r="7" fill={color} />
            <path d="M5.5 5.5l5 5M10.5 5.5l-5 5" stroke="#fff" strokeWidth="1.8" strokeLinecap="round" />
        </svg>
    );
}
