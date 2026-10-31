import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import PageHeader from '../../../Components/PageHeader';
import Button from '../../../Components/ui/Button';
import AppLayout from '../../../Layouts/AppLayout';
import AlertsSection from './components/AlertsSection';
import BinsSection from './components/BinsSection';
import ReportStat from './components/ReportStat';
import ZonesSection from './components/ZonesSection';

export default function DailyReport({ summary, previousDate, nextDate, reportEnabled, reportTime }) {
    const { auth } = usePage().props;
    const [sending, setSending] = useState(false);
    const { totals } = summary;

    const send = () => {
        setSending(true);
        router.post(`/reports/daily/${summary.date}/send`, {}, { preserveScroll: true, onFinish: () => setSending(false) });
    };

    return (
        <>
            <Head title={`Daily summary · ${summary.date}`} />

            <PageHeader
                visible
                eyebrow="Daily summary"
                title={summary.label}
                subtitle={
                    summary.complete
                        ? reportEnabled
                            ? `Sent automatically each morning at ${reportTime}.`
                            : 'Automatic sending is off (Settings → Daily summary).'
                        : 'Today so far. The day is not over yet.'
                }
                actions={
                    <div className="flex flex-wrap gap-2 print:hidden">
                        <Button variant="secondary" size="md" icon="arrowLeft" href={`/reports/daily/${previousDate}`} aria-label="Previous day" />
                        <Button variant="secondary" size="md" icon="arrowRight" href={nextDate ? `/reports/daily/${nextDate}` : undefined} disabled={!nextDate} aria-label="Next day" />
                        <Button variant="secondary" icon="printer" onClick={() => window.print()}>
                            Print / PDF
                        </Button>
                        {auth.can.manage && (
                            <Button icon="send" loading={sending} onClick={send}>
                                Send now
                            </Button>
                        )}
                    </div>
                }
            />

            <div className="space-y-4 sm:space-y-6">
                <section aria-label="Headline" className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
                    <ReportStat label="Bins reporting" value={`${totals.reporting} / ${totals.bins}`} detail={totals.reporting < totals.bins ? 'Some bins sent nothing' : 'Every bin reported'} />
                    <ReportStat label="Reached full" value={totals.reachedFull} detail={totals.reachedFull ? 'See the table below' : 'No bin got full'} />
                    <ReportStat label="Times emptied" value={totals.emptied} detail={`Strong odour in ${totals.strongOdour} bin${totals.strongOdour === 1 ? '' : 's'}`} />
                    <ReportStat
                        label="Alerts"
                        value={summary.alerts.length}
                        detail={summary.alerts.length ? `${summary.alerts.filter((a) => !a.resolved).length} still open` : 'None raised'}
                    />
                </section>

                <ZonesSection zones={summary.zones} />

                <BinsSection bins={summary.bins} />

                <AlertsSection alerts={summary.alerts} />
            </div>
        </>
    );
}

DailyReport.layout = (page) => <AppLayout>{page}</AppLayout>;
