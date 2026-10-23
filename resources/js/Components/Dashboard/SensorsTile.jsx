import StatTile from './StatTile';
import StatusBadge from './StatusBadge';

export const COLD_THRESHOLD = 18;

export default function SensorsTile({ sensors }) {
    const online = sensors.filter((s) => s.online).length;

    return (
        <StatTile
            icon="sensor"
            label="Sensors online"
            value={`${online} / ${sensors.length}`}
            status={
                sensors.length > 0 &&
                (online === sensors.length ? (
                    <StatusBadge status="good">All reporting</StatusBadge>
                ) : (
                    <StatusBadge status="critical">{sensors.length - online} offline</StatusBadge>
                ))
            }
        />
    );
}
