import { useRef, useState } from 'react';
import { isNightHour, useSettings } from '../../../Components/Dashboard/hooks';
import { formatHour } from '../../../Components/Dashboard/time';

export const MAX_DAYS = 14;

const dayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric' });
const longDayFormat = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'short' });

/**
 * Local days from `since` to `until` (the most recent MAX_DAYS), each with 24 hourly slots.
 */
export function dayRows(since, until, empty) {
    const start = new Date(since);
    start.setHours(0, 0, 0, 0);
    const days = [];

    for (let d = new Date(start); d <= new Date(until); d.setDate(d.getDate() + 1)) {
        days.push({ date: new Date(d), key: d.toDateString(), hours: Array.from({ length: 24 }, empty) });
    }

    return days.slice(-MAX_DAYS);
}

/**
 * Day-by-hour grid: one row per local day, one cell per hour, with a night-hours marker and a
 * hover tooltip. `fill(value)` colours a cell; `describe(value)` is its tooltip/screen-reader text.
 */
export default function HourHeatmap({ days, fill, describe }) {
    const settings = useSettings();
    const [hover, setHover] = useState(null);
    const frame = useRef(null);

    return (
        <div ref={frame} className="relative" onMouseLeave={() => setHover(null)}>
            <div className="overflow-x-auto">
                <table className="w-full min-w-[520px] table-fixed border-separate border-spacing-0.5 text-[11px] text-muted">
                    <thead>
                        <tr>
                            <th className="w-14" />
                            {Array.from({ length: 24 }, (_, hour) => (
                                <th key={hour} className="pb-1 text-left font-normal tabular-nums">
                                    {hour % 3 === 0 ? formatHour(hour).replace(/:00/, '') : ''}
                                </th>
                            ))}
                        </tr>
                        <tr aria-hidden="true">
                            <td />
                            {Array.from({ length: 24 }, (_, hour) => (
                                <td key={hour} className="pb-1">
                                    {isNightHour(hour, settings) && <span className="block h-1 rounded-full bg-[var(--baseline)]" />}
                                </td>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {days.map((day) => (
                            <tr key={day.key}>
                                <th scope="row" className="pr-2 text-left font-normal whitespace-nowrap text-ink-2">
                                    {dayFormat.format(day.date)}
                                </th>
                                {day.hours.map((value, hour) => (
                                    <td key={hour} className="p-0">
                                        <span
                                            className={`block h-5 rounded-[3px] transition-shadow ${
                                                hover?.day === day.key && hover.hour === hour ? 'ring-2 ring-ink' : ''
                                            }`}
                                            style={fill(value)}
                                            onMouseEnter={(e) => {
                                                const cell = e.currentTarget.getBoundingClientRect();
                                                const box = frame.current.getBoundingClientRect();
                                                setHover({ day: day.key, hour, value, date: day.date, x: cell.left - box.left + cell.width / 2, y: cell.top - box.top });
                                            }}
                                        >
                                            <span className="sr-only">
                                                {formatHour(hour)}: {describe(value)}
                                            </span>
                                        </span>
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>

            {hover && (
                <div
                    className="pointer-events-none absolute z-10 -translate-x-1/2 -translate-y-full rounded-md border border-hairline bg-surface px-3 py-2 text-xs whitespace-nowrap shadow-lg"
                    style={{ left: hover.x, top: hover.y - 6 }}
                >
                    <p className="text-muted">
                        {longDayFormat.format(hover.date)}, {formatHour(hover.hour)}–{formatHour((hover.hour + 1) % 24)}
                    </p>
                    <p className="mt-0.5 font-semibold text-ink tabular-nums">{describe(hover.value)}</p>
                </div>
            )}
        </div>
    );
}

export function Swatch({ style }) {
    return <span className="size-3 shrink-0 rounded-[3px]" style={style} />;
}
