import { useSettings } from '../../../Components/Dashboard/hooks';
import StatTile from '../../../Components/Dashboard/StatTile';
import { formatHour } from '../../../Components/Dashboard/time';

/**
 * Headline figures for the shape of the day.
 */
export default function RoutineSummary({ byHour, total, night, firstHour, lastHour, rangeLabel }) {
    const peak = total ? byHour.indexOf(Math.max(...byHour)) : null;
    const { night_start: nightStart, night_end: nightEnd } = useSettings();
    const nightWindow = `${formatHour(nightStart)}–${formatHour(nightEnd)}`;

    return (
        <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
            <StatTile
                icon="activity"
                label="Busiest hour"
                value={peak === null ? '—' : formatHour(peak)}
                detail={peak === null ? 'No motion in this range' : `${byHour[peak].toLocaleString()} activations`}
            />
            <StatTile
                icon="clock"
                label="Daytime activity"
                value={firstHour === null ? '—' : `${formatHour(firstHour)}–${formatHour((lastHour + 1) % 24)}`}
                detail={`First to last active hour outside ${nightWindow}`}
            />
            <StatTile
                icon="bell"
                label="Night-time activity"
                value={night.toLocaleString()}
                detail={total ? `${Math.round((night / total) * 100)}% of activations, ${nightWindow}` : nightWindow}
            />
            <StatTile icon="overview" label="Total activations" value={total.toLocaleString()} detail={rangeLabel} />
        </section>
    );
}
