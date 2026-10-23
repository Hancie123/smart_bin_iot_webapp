import { Head } from '@inertiajs/react';
import { useLiveData } from '../../Components/Dashboard/hooks';
import { timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import AppLayout from '../../Layouts/AppLayout';
import CollectorCard from './components/CollectorCard';
import SensorSummary from './components/SensorSummary';
import SensorTable from './components/SensorTable';

export default function Sensors({ generatedAt, sensors, rooms }) {
    const loading = useLiveData();
    const now = new Date(generatedAt).getTime();

    return (
        <>
            <Head title="Sensors" />

            <PageHeader title="Sensors" subtitle={`Health of every connected device · updated ${timeAgo(generatedAt)}`} />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <CollectorCard />

                <SensorSummary sensors={sensors} />

                <SensorTable sensors={sensors} rooms={rooms} now={now} />
            </div>
        </>
    );
}

Sensors.layout = (page) => <AppLayout>{page}</AppLayout>;
