import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import { formatHour } from '../../../Components/Dashboard/time';
import PageHeader from '../../../Components/PageHeader';
import Button from '../../../Components/ui/Button';
import AppLayout from '../../../Layouts/AppLayout';
import ActivitySection from './components/ActivitySection';
import AlertsSection from './components/AlertsSection';
import NightSection from './components/NightSection';
import ReportStat from './components/ReportStat';

export default function DailyReport({ summary, previousDate, nextDate, reportEnabled, reportTime }) {
    const { auth } = usePage().props;
    const [sending, setSending] = useState(false);
    const { environment: env } = summary;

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
                    <ReportStat
                        label="Activations"
                        value={summary.activity.total}
                        detail={summary.activity.typical !== null ? `Typical day: ${summary.activity.typical}` : 'No baseline yet'}
                    />
                    <ReportStat
                        label="Active hours"
                        value={summary.activity.firstActive ? `${summary.activity.firstActive}–${summary.activity.lastActive}` : '—'}
                        detail={summary.activity.peakHour !== null ? `Busiest around ${formatHour(summary.activity.peakHour)}` : 'No daytime motion'}
                    />
                    <ReportStat
                        label="Temperature"
                        value={env.avg !== null ? `${env.avg}°C` : '—'}
                        detail={env.avg !== null ? `Range ${env.min}–${env.max}°C${env.humidity !== null ? ` · ${env.humidity}% humidity` : ''}` : 'No readings'}
                    />
                    <ReportStat
                        label="Alerts"
                        value={summary.alerts.length}
                        detail={summary.alerts.length ? `${summary.alerts.filter((a) => !a.resolved).length} still open` : 'None raised'}
                    />
                </section>

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                    <NightSection night={summary.night} />
                    <ActivitySection activity={summary.activity} coldShare={env.coldMinutesShare} />
                </div>

                <AlertsSection alerts={summary.alerts} />
            </div>
        </>
    );
}

DailyReport.layout = (page) => <AppLayout>{page}</AppLayout>;
