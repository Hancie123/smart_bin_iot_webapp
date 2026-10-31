import { Link } from '@inertiajs/react';
import AlertItem from '../../../Components/AlertItem';
import { EmptyState } from '../../../Components/ui/Card';

export default function OpenAlerts({ alerts }) {
    return (
        <section className="rounded-md border border-hairline bg-surface p-4 sm:p-5">
            <header className="mb-1 flex items-start justify-between gap-3">
                <div>
                    <h2 className="text-sm font-semibold text-ink">Open alerts</h2>
                    <p className="mt-0.5 text-xs text-ink-2">Most urgent first</p>
                </div>
                <Link href="/alerts" className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
                    All alerts →
                </Link>
            </header>

            {alerts.length === 0 ? (
                <div className="mt-3">
                    <EmptyState compact variant="done" icon="bell" title="Everything looks normal">
                        No open alerts.
                    </EmptyState>
                </div>
            ) : (
                <div className="divide-y divide-hairline">
                    {alerts.map((alert) => (
                        <AlertItem key={alert.id} alert={alert} compact />
                    ))}
                </div>
            )}
        </section>
    );
}
