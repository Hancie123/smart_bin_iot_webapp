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

export const WASTE_TYPES = {
    general: { label: 'General', short: 'GEN' },
    recycling: { label: 'Recycling', short: 'REC' },
    organic: { label: 'Organic', short: 'ORG' },
    glass: { label: 'Glass', short: 'GLS' },
};

// The sensors a device can say it has fitted (Bin::DEVICE_SENSORS).
export const SENSOR_LABELS = {
    distance: 'Fill level (ultrasonic)',
    temperature: 'Temperature',
    gas: 'Odour (gas)',
    gps: 'GPS location',
    tilt: 'Tilt / tamper',
    battery: 'Battery',
};

export function WasteTypeTag({ type }) {
    const info = WASTE_TYPES[type] ?? WASTE_TYPES.general;

    return (
        <span className="inline-flex items-center rounded bg-wash px-1.5 py-px text-[10px] font-semibold tracking-wide text-ink-2 uppercase ring-1 ring-hairline ring-inset" title={`${info.label} waste`}>
            {info.label}
        </span>
    );
}

const clock = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const weekdayClock = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' });

/**
 * "Full in ~6 h" style text from the bin's fill forecast, or null when there is none.
 */
export function forecastText(bin, now = Date.now()) {
    if (bin.fillLevel === 'full') {
        return 'Full now';
    }

    if (bin.hoursToFull === null || bin.hoursToFull === undefined) {
        return null;
    }

    const at = new Date(bin.fullAt);
    const sameDay = at.toDateString() === new Date(now).toDateString();
    const when = sameDay ? `today ${clock.format(at)}` : weekdayClock.format(at);
    const hours = bin.hoursToFull < 1 ? '<1 h' : bin.hoursToFull < 48 ? `~${Math.round(bin.hoursToFull)} h` : `~${Math.round(bin.hoursToFull / 24)} days`;

    return `Full in ${hours} (${when})`;
}

const SIGNAL_LABELS = { good: 'Good signal', fair: 'Fair signal', weak: 'Weak signal' };

/**
 * Device problems as badges: knocked over, moved, low battery, weak signal. Renders nothing
 * when the device is healthy.
 */
export function HealthBadges({ bin }) {
    const issues = [
        bin.tilted && ['critical', 'Knocked over'],
        bin.moved && ['critical', `Moved ${formatDistance(bin.metresFromHome)}`],
        bin.lowBattery && ['warning', `Battery ${bin.battery}%`],
        bin.signalLevel === 'weak' && ['warning', 'Weak signal'],
    ].filter(Boolean);

    if (issues.length === 0) {
        return null;
    }

    return (
        <span className="flex flex-wrap gap-x-2 gap-y-0.5">
            {issues.map(([status, label]) => (
                <StatusBadge key={label} status={status}>
                    {label}
                </StatusBadge>
            ))}
        </span>
    );
}

export function signalLabel(bin) {
    return bin.rssi === null ? null : `${SIGNAL_LABELS[bin.signalLevel]} (${bin.rssi} dBm)`;
}

export function formatDistance(metres) {
    if (metres === null || metres === undefined) {
        return '—';
    }

    return metres >= 1000 ? `${(metres / 1000).toFixed(1)} km` : `${metres} m`;
}

/**
 * A 0-100 value as a colour on the good → warning → critical scale, read from the theme so
 * the heat map matches the rest of the app in light and dark.
 */
export function heatColor(value) {
    const style = getComputedStyle(document.documentElement);
    const stops = ['--status-good', '--status-warning', '--status-critical'].map((name) => hexToRgb(style.getPropertyValue(name).trim()));
    const t = Math.max(0, Math.min(1, value / 100)) * (stops.length - 1);
    const i = Math.min(stops.length - 2, Math.floor(t));
    const f = t - i;
    const mix = stops[i].map((channel, c) => Math.round(channel + (stops[i + 1][c] - channel) * f));

    return `rgb(${mix.join(', ')})`;
}

function hexToRgb(hex) {
    const value = hex.replace('#', '');
    const full = value.length === 3 ? value.replace(/./g, '$&$&') : value;

    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16) || 0);
}
