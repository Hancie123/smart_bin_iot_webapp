import StatusBadge from '../Dashboard/StatusBadge';

export const FILL_LEVELS = {
    ok: { label: 'OK', status: 'good', color: 'var(--status-good)' },
    nearly_full: { label: 'Nearly full', status: 'warning', color: 'var(--status-warning)' },
    full: { label: 'Full', status: 'critical', color: 'var(--status-critical)' },
};

export const ODOUR_LEVELS = {
    fresh: { label: 'Fresh', status: 'good' },
    moderate: { label: 'Moderate', status: 'warning' },
    strong: { label: 'Strong', status: 'critical' },
};

/**
 * Fill level as a bar plus the percentage, coloured by the configured thresholds.
 */
export function FillBar({ bin, className = 'w-28' }) {
    if (bin.fillPercent === null) {
        return <span className="text-muted">No reading</span>;
    }

    const level = FILL_LEVELS[bin.fillLevel];

    return (
        <span className="flex items-center gap-2" title={`${bin.fillPercent}% full · ${level.label}`}>
            <span className={`h-2 overflow-hidden rounded-full bg-wash ring-1 ring-hairline ring-inset ${className}`} aria-hidden="true">
                <span className="block h-full rounded-full transition-[width]" style={{ width: `${bin.fillPercent}%`, background: level.color }} />
            </span>
            <span className="font-semibold text-ink tabular-nums">{bin.fillPercent}%</span>
        </span>
    );
}

export function FillBadge({ level }) {
    return level ? <StatusBadge status={FILL_LEVELS[level].status}>{FILL_LEVELS[level].label}</StatusBadge> : <StatusBadge status="neutral">No reading</StatusBadge>;
}

export function OdourBadge({ level }) {
    return level ? <StatusBadge status={ODOUR_LEVELS[level].status}>{ODOUR_LEVELS[level].label}</StatusBadge> : <StatusBadge status="neutral">No reading</StatusBadge>;
}

export function hasLocation(bin) {
    return bin.latitude !== null && bin.longitude !== null;
}

export function mapsUrl(bin) {
    return `https://www.google.com/maps/search/?api=1&query=${bin.latitude},${bin.longitude}`;
}

export function formatCoordinates(bin) {
    return `${bin.latitude.toFixed(5)}, ${bin.longitude.toFixed(5)}`;
}
