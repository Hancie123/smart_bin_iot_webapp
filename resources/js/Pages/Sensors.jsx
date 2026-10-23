import { Head } from '@inertiajs/react';
import { useLiveData } from '../Components/Dashboard/hooks';
import SensorTable from '../Components/Dashboard/SensorTable';
import SensorsTile from '../Components/Dashboard/SensorsTile';
import StatTile from '../Components/Dashboard/StatTile';
import StatusBadge from '../Components/Dashboard/StatusBadge';
import { timeAgo } from '../Components/Dashboard/time';
import PageHeader from '../Components/PageHeader';
import AppLayout from '../Layouts/AppLayout';

const LOW_BATTERY = 20;

export default function Sensors({ generatedAt, sensors }) {
    const loading = useLiveData();
    const now = new Date(generatedAt).getTime();
    const offline = sensors.filter((s) => !s.online);
    const lowBattery = sensors.filter((s) => s.battery !== null && s.battery <= LOW_BATTERY);
    const unassigned = sensors.filter((s) => s.room === null);

    return (
        <>
            <Head title="Sensors" />

            <PageHeader title="Sensors" subtitle={`Health of every connected device · updated ${timeAgo(generatedAt)}`} />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <SensorsTile sensors={sensors} />
                    <StatTile
                        icon="alert"
                        label="Offline"
                        value={offline.length}
                        detail={offline.length ? offline.map((s) => s.deviceId).join(', ') : 'Every sensor is reporting'}
                    />
                    <StatTile
                        icon="bell"
                        label="Low battery"
                        value={lowBattery.length}
                        status={lowBattery.length > 0 && <StatusBadge status="warning">{LOW_BATTERY}% or less</StatusBadge>}
                        detail={lowBattery.length ? lowBattery.map((s) => s.deviceId).join(', ') : 'All batteries healthy'}
                    />
                    <StatTile
                        icon="overview"
                        label="Without a room"
                        value={unassigned.length}
                        detail={unassigned.length ? 'Assign rooms to name them on charts' : 'All sensors placed'}
                    />
                </section>

                <SensorTable sensors={sensors} now={now} />
            </div>
        </>
    );
}

Sensors.layout = (page) => <AppLayout>{page}</AppLayout>;
