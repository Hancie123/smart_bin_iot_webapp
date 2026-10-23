import { useSettings } from '../../../Components/Dashboard/hooks';
import StatTile from '../../../Components/Dashboard/StatTile';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { timeAgo } from '../../../Components/Dashboard/time';

/**
 * Current temperature across rooms, flagging any below the cold threshold.
 */
export default function TemperatureTile({ readings, now }) {
    const coldThreshold = Number(useSettings().cold_threshold);
    const temperatures = readings.filter((r) => r.temperature !== null);

    if (temperatures.length === 0) {
        return <StatTile icon="thermometer" label="Temperature now" value="—" detail="No readings yet" />;
    }

    const values = temperatures.map((r) => r.temperature);
    const min = Math.min(...values);
    const max = Math.max(...values);
    const latest = temperatures.reduce((a, b) => (new Date(a.t) > new Date(b.t) ? a : b));
    const cold = temperatures.filter((r) => r.temperature < coldThreshold);

    return (
        <StatTile
            icon="thermometer"
            label="Temperature now"
            value={min === max ? `${min.toFixed(1)}°C` : `${min.toFixed(1)}–${max.toFixed(1)}°C`}
            detail={temperatures.length === 1 ? `${latest.location} · ${timeAgo(latest.t, now)}` : `${temperatures.length} locations`}
            status={
                cold.length > 0 && (
                    <StatusBadge status="warning">
                        Below {coldThreshold}°C{temperatures.length > 1 ? ` in ${cold.map((r) => r.location).join(', ')}` : ''}
                    </StatusBadge>
                )
            }
        />
    );
}
