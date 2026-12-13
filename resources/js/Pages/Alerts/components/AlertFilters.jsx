import Button from '../../../Components/ui/Button';
import { Select } from '../../../Components/ui/Form';

const STATUSES = [
    ['open', 'Open'],
    ['attention', 'Needs attention'],
    ['resolved', 'Resolved'],
    ['all', 'All'],
];

export default function AlertFilters({ filters, zones = [], onChange, onShowRules }) {
    return (
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
            <div role="tablist" aria-label="Alert status" className="grid grid-cols-4 rounded-md border border-hairline bg-surface p-1 text-sm sm:inline-grid">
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

            <div className="flex flex-wrap items-center justify-end gap-2 sm:flex-nowrap">
            {zones.length > 0 && (
                <Select compact aria-label="Zone" value={filters.zone ?? ''} onChange={(e) => onChange({ zone: e.target.value || undefined, page: undefined })} className="sm:w-48">
                    <option value="">All zones</option>
                    {zones.map((zone) => (
                        <option key={zone.id} value={zone.id}>
                            {zone.name}
                        </option>
                    ))}
                </Select>
            )}
            <Select
                compact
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
            <Button variant="secondary" icon="alert" onClick={onShowRules}>
                How alerts are raised
            </Button>
            </div>
        </div>
    );
}
