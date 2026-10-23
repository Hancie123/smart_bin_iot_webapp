import { Select } from '../../../Components/ui/Form';

const STATUSES = [
    ['open', 'Open'],
    ['attention', 'Needs attention'],
    ['resolved', 'Resolved'],
    ['all', 'All'],
];

export default function AlertFilters({ filters, onChange }) {
    return (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div role="tablist" aria-label="Alert status" className="grid grid-cols-4 rounded-lg border border-hairline bg-surface shadow-card p-1 text-sm sm:inline-grid">
                {STATUSES.map(([value, label]) => (
                    <button
                        key={value}
                        type="button"
                        role="tab"
                        aria-selected={filters.status === value}
                        onClick={() => onChange({ status: value, page: undefined })}
                        className={`rounded-md px-2 py-1.5 whitespace-nowrap transition-colors sm:px-3 ${
                            filters.status === value ? 'bg-accent font-semibold text-accent-ink shadow-sm' : 'text-ink-2 hover:bg-wash hover:text-ink'
                        }`}
                    >
                        {label}
                    </button>
                ))}
            </div>

            <Select
                aria-label="Severity"
                value={filters.severity ?? ''}
                onChange={(e) => onChange({ severity: e.target.value || undefined, page: undefined })}
                className="sm:w-48"
            >
                <option value="">All severities</option>
                <option value="critical">Critical</option>
                <option value="warning">Warning</option>
                <option value="info">Info</option>
            </Select>
        </div>
    );
}
