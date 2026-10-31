import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';
import BinMap from '../../../Components/Bins/BinMap';
import { FillBadge, FillBar, OdourBadge, formatCoordinates, hasLocation, mapsUrl } from '../../../Components/Bins/status';
import { useChartColors } from '../../../Components/Dashboard/colors';
import { useLiveData } from '../../../Components/Dashboard/hooks';
import RangeSelector from '../../../Components/Dashboard/RangeSelector';
import StatTile from '../../../Components/Dashboard/StatTile';
import StatusBadge from '../../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../../Components/Dashboard/time';
import Icon from '../../../Components/Icon';
import PageHeader from '../../../Components/PageHeader';
import Button from '../../../Components/ui/Button';
import Card from '../../../Components/ui/Card';
import AppLayout from '../../../Layouts/AppLayout';
import BinFormModal from '../components/BinFormModal';
import BinHistoryChart from './components/BinHistoryChart';

export default function BinShow({ range, since, generatedAt, bin, history }) {
    const { auth } = usePage().props;
    const loading = useLiveData();
    const colors = useChartColors();
    const [editing, setEditing] = useState(false);
    const now = new Date(generatedAt).getTime();

    const remove = () => {
        if (confirm(`Delete ${bin.name} and all of its readings? A device that is still running will add the bin again on its next message.`)) {
            router.delete(`/bins/${bin.id}`);
        }
    };

    return (
        <>
            <Head title={bin.name} />

            <PageHeader
                visible
                eyebrow={
                    <Button variant="ghost" size="sm" href="/bins" icon="arrowLeft" className="-ml-3 mb-1">
                        All bins
                    </Button>
                }
                title={bin.name}
                subtitle={[bin.code, bin.address].filter(Boolean).join(' · ')}
                actions={
                    <div className="flex flex-wrap items-center gap-2">
                        <RangeSelector range={range} />
                        {auth.can.manage && (
                            <>
                                <Button variant="secondary" icon="edit" onClick={() => setEditing(true)}>
                                    Edit
                                </Button>
                                <Button variant="ghost" icon="trash" onClick={remove} aria-label={`Delete ${bin.name}`} />
                            </>
                        )}
                    </div>
                }
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Current readings" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-4">
                    <StatTile
                        icon="trash"
                        label="Fill level"
                        value={bin.fillPercent === null ? '—' : `${bin.fillPercent}%`}
                        status={<FillBadge level={bin.fillLevel} />}
                        detail={bin.distanceCm !== null ? `${bin.distanceCm} cm to rubbish · ${bin.depthCm} cm deep` : `${bin.depthCm} cm deep`}
                    />
                    <StatTile
                        icon="droplet"
                        label="Odour"
                        value={bin.gasPpm === null ? '—' : `${Math.round(bin.gasPpm)} ppm`}
                        status={<OdourBadge level={bin.odourLevel} />}
                        detail="Gas sensor"
                    />
                    <StatTile icon="thermometer" label="Temperature" value={bin.temperature === null ? '—' : `${bin.temperature.toFixed(1)}°C`} detail="Inside the bin" />
                    <StatTile
                        icon="clock"
                        label="Last seen"
                        value={bin.lastSeenAt ? timeAgo(bin.lastSeenAt, now) : 'Never'}
                        status={bin.lastSeenAt && <StatusBadge status={bin.online ? 'good' : 'critical'}>{bin.online ? 'Reporting' : 'Offline'}</StatusBadge>}
                        detail={bin.lastSeenAt ? formatDateTime(bin.lastSeenAt) : 'Waiting for the first message'}
                    />
                </section>

                <div className="grid gap-4 sm:gap-6 xl:grid-cols-3">
                    <Card title="Location" subtitle="Updated by the bin's GPS on every message" className="xl:col-span-2">
                        <BinMap bins={[bin]} className="h-72" linkToBins={false} />
                    </Card>

                    <Card title="Details">
                        <dl className="space-y-3 text-sm">
                            <Detail label="Fill">
                                <FillBar bin={bin} className="w-36" />
                            </Detail>
                            <Detail label="Coordinates">
                                {hasLocation(bin) ? (
                                    <a href={mapsUrl(bin)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 tabular-nums hover:underline">
                                        {formatCoordinates(bin)}
                                        <Icon name="arrowRight" className="size-3.5 -rotate-45" />
                                    </a>
                                ) : (
                                    <span className="text-muted">No GPS fix yet</span>
                                )}
                            </Detail>
                            <Detail label="Address">{bin.address ?? <span className="text-muted">—</span>}</Detail>
                            <Detail label="MQTT topic">
                                <code className="text-xs">smart_bin/bin/{bin.code}</code>
                            </Detail>
                        </dl>
                    </Card>
                </div>

                <BinHistoryChart metric="fill" history={history} since={since} until={generatedAt} range={range} colors={colors} />
                <div className="grid gap-4 sm:gap-6 xl:grid-cols-2">
                    <BinHistoryChart metric="gas" history={history} since={since} until={generatedAt} range={range} colors={colors} />
                    <BinHistoryChart metric="temperature" history={history} since={since} until={generatedAt} range={range} colors={colors} />
                </div>
            </div>

            <BinFormModal open={editing} bin={bin} onClose={() => setEditing(false)} />
        </>
    );
}

BinShow.layout = (page) => <AppLayout>{page}</AppLayout>;

function Detail({ label, children }) {
    return (
        <div>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 text-ink">{children}</dd>
        </div>
    );
}
