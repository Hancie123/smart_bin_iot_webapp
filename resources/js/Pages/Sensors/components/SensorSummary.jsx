import SensorsTile from '../../../Components/Dashboard/SensorsTile';
import StatTile from '../../../Components/Dashboard/StatTile';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';

const LOW_BATTERY = 20;

/**
 * Device health at a glance: online, offline, low battery and unplaced sensors.
 */
export default function SensorSummary({ sensors }) {
    const offline = sensors.filter((s) => !s.online);
    const lowBattery = sensors.filter((s) => s.battery !== null && s.battery <= LOW_BATTERY);
    const unassigned = sensors.filter((s) => s.room === null);

    return (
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
    );
}
