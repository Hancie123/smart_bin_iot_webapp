import { Head, usePage } from '@inertiajs/react';
import StatTile from '../../Components/Dashboard/StatTile';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { useLiveData } from '../../Components/Dashboard/hooks';
import { timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import AppLayout from '../../Layouts/AppLayout';
import BinsOverview from './components/BinsOverview';
import OpenAlerts from './components/OpenAlerts';
import StatusOverview from './components/StatusOverview';

export default function Dashboard({ generatedAt, bins, weekAverages, openAlerts }) {
    const { auth } = usePage().props;
    const loading = useLiveData();
    const now = new Date(generatedAt).getTime();

    const withFill = bins.filter((b) => b.fillPercent !== null);
    const averageFill = withFill.length ? Math.round(withFill.reduce((sum, b) => sum + b.fillPercent, 0) / withFill.length) : null;
    const nearlyFull = bins.filter((b) => b.fillLevel === 'nearly_full');
    const fillingSoon = bins.filter((b) => b.online && b.fillLevel !== 'full' && b.hoursToFull !== null && b.hoursToFull <= 24);
    const smelly = bins.filter((b) => b.odourLevel === 'strong');
    const moderate = bins.filter((b) => b.odourLevel === 'moderate');
    const temperatures = bins.filter((b) => b.temperature !== null);
    const hottest = temperatures.length ? temperatures.reduce((a, b) => (b.temperature > a.temperature ? b : a)) : null;

    return (
        <>
            <Head title="Dashboard" />

            <PageHeader visible eyebrow={`${greeting()}, ${auth.user.name.split(' ')[0]}`} title="Bin overview" subtitle={`Updated ${timeAgo(generatedAt)}`} />

            <div className={`space-y-4 transition-opacity sm:space-y-5 ${loading ? 'opacity-60' : ''}`}>
                <StatusOverview alerts={openAlerts} bins={bins} now={now} />

                <section aria-label="Key measures" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 sm:gap-5 xl:grid-cols-4">
                    <StatTile icon="trash" label="Average fill" value={averageFill === null ? '—' : `${averageFill}%`} detail={`Across ${withFill.length} bin${withFill.length === 1 ? '' : 's'}`} />
                    <StatTile
                        icon="clock"
                        label="Full within 24 h"
                        value={fillingSoon.length}
                        status={nearlyFull.length > 0 && <StatusBadge status="warning">{nearlyFull.length} nearly full</StatusBadge>}
                        detail={fillingSoon.length ? fillingSoon.map((b) => b.name).join(', ') : 'None filling fast'}
                    />
                    <StatTile
                        icon="droplet"
                        label="Strong odour"
                        value={smelly.length}
                        status={moderate.length > 0 && <StatusBadge status="warning">{moderate.length} moderate</StatusBadge>}
                        detail={smelly.length ? smelly.map((b) => b.name).join(', ') : 'No strong odours'}
                    />
                    <StatTile
                        icon="thermometer"
                        label="Hottest bin"
                        value={hottest ? `${hottest.temperature.toFixed(1)}°C` : '—'}
                        detail={hottest ? hottest.name : 'No temperature readings'}
                    />
                </section>

                <BinsOverview bins={bins} weekAverages={weekAverages} />

                <OpenAlerts alerts={openAlerts} />
            </div>
        </>
    );
}

Dashboard.layout = (page) => <AppLayout>{page}</AppLayout>;

function greeting() {
    const hour = new Date().getHours();

    return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}
