import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import AlertItem from '../../Components/AlertItem';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import { EmptyState } from '../../Components/ui/Card';
import Pagination from '../../Components/ui/Pagination';
import SeverityIcon from '../../Components/ui/SeverityIcon';
import AppLayout from '../../Layouts/AppLayout';
import AlertFilters from './components/AlertFilters';
import RulesInfo from './components/RulesInfo';

export default function Alerts({ alerts, filters, counts }) {
    const { auth } = usePage().props;
    const [acking, setAcking] = useState(false);

    const filter = (changes) =>
        router.get('/alerts', { ...filters, ...changes }, { preserveState: true, preserveScroll: true, replace: true });

    const acknowledgeAll = () => {
        setAcking(true);
        router.post('/alerts/acknowledge-all', {}, { preserveScroll: true, onFinish: () => setAcking(false) });
    };

    return (
        <>
            <Head title="Alerts" />

            <PageHeader
                title="Alerts"
                subtitle="Raised automatically from sensor data and checked every minute."
                actions={
                    auth.can.respond &&
                    counts.attention > 0 && (
                        <Button variant="secondary" icon="checkAll" loading={acking} onClick={acknowledgeAll}>
                            Acknowledge all ({counts.attention})
                        </Button>
                    )
                }
            />

            <div className="space-y-4 sm:space-y-6">
                <section aria-label="Summary" className="grid grid-cols-3 gap-3 sm:gap-4">
                    <Count label="Open" value={counts.open} />
                    <Count label="Need attention" value={counts.attention} />
                    <Count label="Critical" value={counts.critical} severity={counts.critical > 0 ? 'critical' : null} />
                </section>

                <AlertFilters filters={filters} onChange={filter} />

                <section className="overflow-hidden rounded-md border border-hairline bg-surface shadow-card">
                    {alerts.data.length === 0 ? (
                        <div className="p-4 sm:p-5">
                            <EmptyState icon={<SeverityIcon severity="good" className="size-6" />} title="No alerts here">
                                {filters.status === 'open' ? 'Nothing needs attention right now.' : 'Try a different filter.'}
                            </EmptyState>
                        </div>
                    ) : (
                        <div className="divide-y divide-hairline">
                            {alerts.data.map((alert) => (
                                <AlertItem key={alert.id} alert={alert} />
                            ))}
                        </div>
                    )}
                </section>

                <Pagination paginator={alerts} />

                <RulesInfo />
            </div>
        </>
    );
}

Alerts.layout = (page) => <AppLayout>{page}</AppLayout>;

function Count({ label, value, severity }) {
    return (
        <div className="rounded-md border border-hairline bg-surface shadow-card p-3 sm:p-4">
            <p className="text-xs text-ink-2 sm:text-sm">{label}</p>
            <p className="mt-1 flex items-center gap-2 text-xl font-semibold text-ink sm:text-2xl">
                {severity && <SeverityIcon severity={severity} className="size-5" />}
                {value}
            </p>
        </div>
    );
}
