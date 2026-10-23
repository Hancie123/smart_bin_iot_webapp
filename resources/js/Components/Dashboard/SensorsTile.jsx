import StatTile from './StatTile';
import StatusBadge from './StatusBadge';

export default function SensorsTile({ sensors }) {
    const online = sensors.filter((s) => s.status === 'online').length;
    const offline = sensors.filter((s) => s.status === 'offline').length;
    const idle = sensors.length - online - offline;

    return (
        <StatTile
            icon="sensor"
            label="Sensors online"
            value={`${online} / ${sensors.length}`}
            status={
                sensors.length > 0 &&
                (offline > 0 ? (
                    <StatusBadge status="critical">{offline} offline</StatusBadge>
                ) : idle > 0 ? (
                    <StatusBadge status="neutral">{idle} idle or unknown</StatusBadge>
                ) : (
                    <StatusBadge status="good">All reporting</StatusBadge>
                ))
            }
        />
    );
}
