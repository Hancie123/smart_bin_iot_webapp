export const RANGES = [
    { value: '1h', label: 'Last hour', short: '1h' },
    { value: '24h', label: 'Last 24 hours', short: '24h' },
    { value: '7d', label: 'Last 7 days', short: '7 days' },
    { value: '30d', label: 'Last 30 days', short: '30 days' },
];

/**
 * Timeline bucket per range, aligned to the viewer's local clock.
 */
const BUCKETS = {
    '24h': { unit: 'hour', step: 1 },
    '7d': { unit: 'hour', step: 6 },
    '30d': { unit: 'day', step: 1 },
};

export function bucketLabel(range) {
    return { '24h': 'per hour', '7d': 'per 6 hours', '30d': 'per day' }[range];
}

export function floorToBucket(date, range) {
    const { unit, step } = BUCKETS[range];
    const d = new Date(date);

    if (unit === 'day') {
        d.setHours(0, 0, 0, 0);
    } else {
        d.setHours(Math.floor(d.getHours() / step) * step, 0, 0, 0);
    }

    return d;
}

/**
 * Every bucket start between `since` and `until`, so empty periods show as zero, not as gaps.
 */
export function bucketStarts(since, until, range) {
    const { unit, step } = BUCKETS[range];
    const starts = [];
    const end = new Date(until).getTime();

    for (let d = floorToBucket(since, range); d.getTime() <= end; ) {
        starts.push(d.getTime());
        d = new Date(d);
        if (unit === 'day') {
            d.setDate(d.getDate() + step);
        } else {
            d.setHours(d.getHours() + step);
        }
    }

    return starts;
}

const timeFormat = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' });
const dayTimeFormat = new Intl.DateTimeFormat(undefined, {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
});

export function formatTick(ms, range) {
    return range === '1h' || range === '24h' ? timeFormat.format(ms) : dayFormat.format(ms);
}

export function formatBucket(ms, range) {
    if (range === '30d') {
        return dayFormat.format(ms);
    }

    const end = new Date(ms);
    end.setHours(end.getHours() + BUCKETS[range].step);

    return `${dayTimeFormat.format(ms)}–${timeFormat.format(end)}`;
}

export function formatDateTime(value) {
    return value ? dayTimeFormat.format(new Date(value)) : '—';
}

const relative = new Intl.RelativeTimeFormat(undefined, { numeric: 'auto' });

export function timeAgo(value, now = Date.now()) {
    if (!value) {
        return 'never';
    }

    const seconds = Math.round((new Date(value).getTime() - now) / 1000);
    const abs = Math.abs(seconds);

    if (abs < 60) return relative.format(seconds, 'second');
    if (abs < 3600) return relative.format(Math.round(seconds / 60), 'minute');
    if (abs < 86400) return relative.format(Math.round(seconds / 3600), 'hour');

    return relative.format(Math.round(seconds / 86400), 'day');
}

export function formatHour(hour) {
    const d = new Date();
    d.setHours(hour, 0, 0, 0);

    return timeFormat.format(d);
}
