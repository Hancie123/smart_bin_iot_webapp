import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import BinMap from '../../Components/Bins/BinMap';
import { hasLocation } from '../../Components/Bins/status';
import StatTile from '../../Components/Dashboard/StatTile';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { useLiveData } from '../../Components/Dashboard/hooks';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card from '../../Components/ui/Card';
import AppLayout from '../../Layouts/AppLayout';
import BinFormModal from './components/BinFormModal';
import BinTable from './components/BinTable';

export default function Bins({ generatedAt, bins }) {
    const { auth } = usePage().props;
    const loading = useLiveData();
    const [editing, setEditing] = useState(null);
    const now = new Date(generatedAt).getTime();

    const full = bins.filter((b) => b.fillLevel === 'full');
    const nearlyFull = bins.filter((b) => b.fillLevel === 'nearly_full');
    const smelly = bins.filter((b) => b.odourLevel === 'strong');
    const offline = bins.filter((b) => !b.online);
    const unlocated = bins.filter((b) => !hasLocation(b)).length;
    const names = (list) => list.map((b) => b.name).join(', ');

    return (
        <>
            <Head title="Bins" />

            <PageHeader
                title="Bins"
                actions={
                    auth.can.manage && (
                        <Button icon="plus" onClick={() => setEditing({})}>
                            Add bin
                        </Button>
                    )
                }
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile icon="trash" label="Bins" value={bins.length} detail={`${bins.length - offline.length} reporting`} />
                    <StatTile
                        icon="alert"
                        label="Full"
                        value={full.length}
                        status={nearlyFull.length > 0 && <StatusBadge status="warning">{nearlyFull.length} nearly full</StatusBadge>}
                        detail={full.length ? names(full) : 'None need emptying'}
                    />
                    <StatTile icon="droplet" label="Strong odour" value={smelly.length} detail={smelly.length ? names(smelly) : 'All bins fresh or moderate'} />
                    <StatTile icon="sensor" label="Offline" value={offline.length} detail={offline.length ? names(offline) : 'Every bin is reporting'} />
                </section>

                <Card
                    title="Bin map"
                    subtitle={`Live GPS position of each bin, coloured by fill level${unlocated ? `. ${unlocated} bin${unlocated === 1 ? ' has' : 's have'} no location yet` : ''}`}
                >
                    <BinMap bins={bins} className="h-80 sm:h-96" />
                    <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-2">
                        <li><StatusBadge status="good">Below nearly full</StatusBadge></li>
                        <li><StatusBadge status="warning">Nearly full</StatusBadge></li>
                        <li><StatusBadge status="critical">Full</StatusBadge></li>
                    </ul>
                </Card>

                <BinTable bins={bins} now={now} onEdit={setEditing} />
            </div>

            <BinFormModal open={editing !== null} bin={editing?.id ? editing : null} onClose={() => setEditing(null)} />
        </>
    );
}

Bins.layout = (page) => <AppLayout>{page}</AppLayout>;
