const DESCRIPTIONS = {
    bin_readings: 'Every bin message: time (UTC and local), bin, distance, fill %, GPS position, temperature, gas, battery, signal and tilt.',
    alerts: 'Every alert with severity, message, and who acknowledged or resolved it.',
    collections: 'Every emptying: bin, zone, waste type, how full it was, and the driver who marked it.',
};

export default function DatasetPicker({ datasets, counts, value, onChange }) {
    return (
        <div className="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="Dataset">
            {datasets.map((d) => (
                <label
                    key={d.key}
                    className={`flex cursor-pointer gap-3 rounded-md border p-3.5 transition-colors ${
                        value === d.key ? 'border-[var(--accent)] bg-accent-soft' : 'border-hairline hover:bg-wash'
                    }`}
                >
                    <input type="radio" name="dataset" value={d.key} checked={value === d.key} onChange={() => onChange(d.key)} className="mt-0.5 accent-[var(--accent)]" />
                    <span>
                        <span className="block text-sm font-semibold text-ink">{d.label}</span>
                        <span className="mt-0.5 block text-xs text-ink-2">{DESCRIPTIONS[d.key]}</span>
                        {counts[d.key] !== undefined && <span className="mt-1.5 block text-xs text-muted tabular-nums">{Number(counts[d.key]).toLocaleString()} rows stored</span>}
                    </span>
                </label>
            ))}
        </div>
    );
}
