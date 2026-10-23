import SeverityIcon from '../../../Components/ui/SeverityIcon';

/**
 * Plain-language read-out of today against the usual, the core "has something changed?" signal.
 */
export default function DeviationNotice({ comparison, lowActivityPercent }) {
    const { baselineDays, todaySoFar, typicalSoFar } = comparison;

    if (baselineDays < 3 || typicalSoFar < 1) {
        return (
            <Notice severity="info" title="Learning the usual routine">
                {baselineDays === 0
                    ? 'Comparisons start once there is a full previous day of data.'
                    : `Based on ${baselineDays} day${baselineDays === 1 ? '' : 's'} so far. Comparisons become reliable after 3 or more days.`}
            </Notice>
        );
    }

    const percent = Math.round((todaySoFar / typicalSoFar) * 100);
    const low = percent < lowActivityPercent;
    const high = percent > 200 - lowActivityPercent;

    return (
        <Notice
            severity={low ? 'warning' : 'good'}
            title={low ? 'Less active than usual today' : high ? 'More active than usual today' : 'Activity is within the usual range'}
        >
            {todaySoFar} activations so far against a typical {Math.round(typicalSoFar)} by this time ({percent}% of usual), from the last {baselineDays} days.
        </Notice>
    );
}

function Notice({ severity, title, children }) {
    return (
        <div className="flex items-start gap-3 rounded-md border border-hairline bg-surface shadow-card p-4 sm:p-5">
            <SeverityIcon severity={severity} className="mt-0.5 size-5 shrink-0" />
            <div>
                <p className="text-sm font-semibold text-ink">{title}</p>
                <p className="mt-0.5 text-sm text-ink-2">{children}</p>
            </div>
        </div>
    );
}
