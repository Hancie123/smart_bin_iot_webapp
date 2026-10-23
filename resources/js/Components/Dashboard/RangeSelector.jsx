import { router } from '@inertiajs/react';
import { RANGES } from './time';

export default function RangeSelector({ range }) {
    const select = (value) =>
        router.get(window.location.pathname, { range: value }, { preserveState: true, preserveScroll: true, replace: true });

    return (
        <div role="radiogroup" aria-label="Time range" className="grid grid-cols-3 rounded-lg border border-hairline bg-surface shadow-card p-1 text-sm sm:inline-grid">
            {RANGES.map((r) => (
                <button
                    key={r.value}
                    type="button"
                    role="radio"
                    aria-checked={range === r.value}
                    onClick={() => select(r.value)}
                    className={`rounded-md px-3 py-1.5 whitespace-nowrap transition-colors ${
                        range === r.value ? 'bg-accent font-semibold text-accent-ink shadow-sm' : 'text-ink-2 hover:bg-wash hover:text-ink'
                    }`}
                >
                    <span className="sm:hidden">{r.short}</span>
                    <span className="hidden sm:inline">{r.label}</span>
                </button>
            ))}
        </div>
    );
}
