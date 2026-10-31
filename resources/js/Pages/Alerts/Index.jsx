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

export default function Alerts({ alerts, filters, zones, counts }) {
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

                <AlertFilters filters={filters} zones={zones} onChange={filter} />

                <section className="overflow-hidden rounded-md border border-hairline bg-surface">
                    {alerts.data.length === 0 ? (
                        <EmptyState
                            plain
                            icon="bell"
                            variant={filters.status === 'open' ? 'done' : 'search'}
                            title={filters.status === 'open' ? 'All clear' : 'No alerts here'}
                        >
                            {filters.status === 'open' ? 'Nothing needs attention right now. New alerts appear here as soon as a bin raises one.' : 'No alerts match this filter. Try a different one.'}
                        </EmptyState>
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
        <div className="rounded-md border border-hairline bg-surface p-3 sm:p-4">
            <p className="text-xs text-ink-2 sm:text-sm">{label}</p>
            <p className="mt-1 flex items-center gap-2 text-xl font-semibold text-ink sm:text-2xl">
                {severity && <SeverityIcon severity={severity} className="size-5" />}
                {value}
            </p>
        </div>
    );
}
