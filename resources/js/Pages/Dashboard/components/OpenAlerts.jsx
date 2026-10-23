import { Link } from '@inertiajs/react';
import AlertItem from '../../../Components/AlertItem';
import SeverityIcon from '../../../Components/ui/SeverityIcon';

export default function OpenAlerts({ alerts }) {
    return (
        <section className="rounded-xl border border-hairline bg-surface shadow-card p-4 sm:p-5">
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
                <div className="mt-3 flex items-center gap-3 rounded-md bg-wash px-4 py-5">
                    <SeverityIcon severity="good" className="size-5 shrink-0" />
                    <p className="text-sm text-ink-2">Everything looks normal. No open alerts.</p>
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
