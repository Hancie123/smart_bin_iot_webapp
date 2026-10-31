import { Link } from '@inertiajs/react';
import BinMap from '../../../Components/Bins/BinMap';
import { FillBar, OdourBadge } from '../../../Components/Bins/status';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import Card from '../../../Components/ui/Card';

const SHOWN = 6;

/**
 * Where the bins are and which ones need emptying first: the map beside the fullest bins.
 */
export default function BinsOverview({ bins }) {
    const fullest = [...bins].sort((a, b) => (b.fillPercent ?? -1) - (a.fillPercent ?? -1)).slice(0, SHOWN);
    const viewAll = (
        <Link href="/bins" className="shrink-0 rounded-md px-2 py-1 text-xs font-medium text-accent-soft-ink hover:bg-accent-soft">
            All bins →
        </Link>
    );

    return (
        <div className="grid gap-4 sm:gap-5 xl:grid-cols-3">
            <Card title="Bin map" subtitle="Coloured by fill level. Click a bin to open it." className="xl:col-span-2">
                <BinMap bins={bins} className="h-72 sm:h-80" />
            </Card>

            <Card title="Empty first" subtitle="Fullest bins right now" actions={viewAll}>
                {bins.length === 0 ? (
                    <p className="rounded-md bg-wash px-4 py-10 text-center text-sm text-muted">No bins have reported yet.</p>
                ) : (
                    <ul className="-my-2 divide-y divide-hairline">
                        {fullest.map((bin) => (
                            <li key={bin.id}>
                                <Link href={`/bins/${bin.id}`} className="flex items-center gap-3 rounded-md py-2.5 hover:bg-wash">
                                    <span className="min-w-0 flex-1">
                                        <span className="block truncate text-sm font-medium text-ink">{bin.name}</span>
                                        <span className="mt-0.5 flex items-center gap-2">
                                            {bin.online ? <OdourBadge level={bin.odourLevel} /> : <StatusBadge status="critical">Offline</StatusBadge>}
                                        </span>
                                    </span>
                                    <FillBar bin={bin} className="w-20" />
                                </Link>
                            </li>
                        ))}
                    </ul>
                )}
            </Card>
        </div>
    );
}
