import StatusBadge from '../Dashboard/StatusBadge';

const MODES = [
    ['now', 'Fill now'],
    ['week', '7-day hotspots'],
];

/**
 * Switch the bin map between current fill and average fill over the last week.
 */
export default function MapModeToggle({ mode, onChange }) {
    return (
        <div role="radiogroup" aria-label="Map colouring" className="inline-grid grid-cols-2 rounded-md border border-hairline bg-surface p-0.5 text-xs">
            {MODES.map(([value, label]) => (
                <button
                    key={value}
                    type="button"
                    role="radio"
                    aria-checked={mode === value}
                    onClick={() => onChange(value)}
                    className={`rounded px-2.5 py-1 whitespace-nowrap transition-colors ${
                        mode === value ? 'bg-accent font-semibold text-accent-ink' : 'text-ink-2 hover:bg-wash hover:text-ink'
                    }`}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}

/**
 * What the map's colours mean in the current mode.
 */
export function MapLegend({ mode }) {
    if (mode === 'week') {
        return (
            <div className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-ink-2">
                <span>Average fill this week</span>
                <span className="flex items-center gap-1.5">
                    <span className="tabular-nums">0%</span>
                    <span
                        className="h-2 w-28 rounded-full ring-1 ring-hairline ring-inset"
                        style={{ background: 'linear-gradient(90deg, var(--status-good), var(--status-warning), var(--status-critical))' }}
                        aria-hidden="true"
                    />
                    <span className="tabular-nums">100%</span>
                </span>
                <span className="text-muted">Overlapping glows mark hotspots.</span>
            </div>
        );
    }

    return (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
            <li>
                <StatusBadge status="good">Below nearly full</StatusBadge>
            </li>
            <li>
                <StatusBadge status="warning">Nearly full</StatusBadge>
            </li>
            <li>
                <StatusBadge status="critical">Full</StatusBadge>
            </li>
        </ul>
    );
}
