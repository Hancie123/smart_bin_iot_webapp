import { Head, usePage } from '@inertiajs/react';
import { useState } from 'react';
import BinMap from '../../Components/Bins/BinMap';
import MapModeToggle, { MapLegend } from '../../Components/Bins/MapModeToggle';
import { WASTE_TYPES, hasLocation } from '../../Components/Bins/status';
import StatTile from '../../Components/Dashboard/StatTile';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { useLiveData } from '../../Components/Dashboard/hooks';
import { timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card from '../../Components/ui/Card';
import Drawer from '../../Components/ui/Drawer';
import { Select } from '../../Components/ui/Form';
import AppLayout from '../../Layouts/AppLayout';
import BinFormModal from './components/BinFormModal';
import BinTable from './components/BinTable';

export default function Bins({ generatedAt, bins: allBins, zones, devices = [], weekAverages, pendingDevices = [], rejectedDevices = [] }) {
    const { auth } = usePage().props;
    const loading = useLiveData();
    const [editing, setEditing] = useState(null);
    const [listOpen, setListOpen] = useState(false);
    const [zone, setZone] = useState('');
    const [type, setType] = useState('');
    const [mapMode, setMapMode] = useState('now');
    const now = new Date(generatedAt).getTime();

    const bins = allBins.filter(
        (b) => (zone === '' || (zone === 'none' ? b.zoneId === null : String(b.zoneId) === zone)) && (type === '' || b.wasteType === type),
    );
    const full = bins.filter((b) => b.fillLevel === 'full');
    const nearlyFull = bins.filter((b) => b.fillLevel === 'nearly_full');
    const soon = bins.filter((b) => b.fillLevel !== 'full' && b.hoursToFull !== null && b.hoursToFull <= 24);
    const smelly = bins.filter((b) => b.odourLevel === 'strong');
    const offline = bins.filter((b) => !b.online);
    const unhealthy = bins.filter((b) => b.tilted || b.moved || b.lowBattery);
    const unlocated = bins.filter((b) => !hasLocation(b)).length;
    const names = (list) => list.map((b) => b.name).join(', ');

    return (
        <>
            <Head title="Bins" />

            <PageHeader
                title="Bins"
                actions={
                    <>
                        {zones.length > 0 && (
                            <Select compact aria-label="Zone" value={zone} onChange={(e) => setZone(e.target.value)} className="w-full sm:w-48">
                                <option value="">All zones</option>
                                {zones.map((z) => (
                                    <option key={z.id} value={z.id}>
                                        {z.name}
                                    </option>
                                ))}
                                <option value="none">No zone</option>
                            </Select>
                        )}
                        <Select compact aria-label="Waste type" value={type} onChange={(e) => setType(e.target.value)} className="w-full sm:w-48">
                            <option value="">All waste types</option>
                            {Object.entries(WASTE_TYPES).map(([value, info]) => (
                                <option key={value} value={value}>
                                    {info.label}
                                </option>
                            ))}
                        </Select>
                        <Button variant="secondary" icon="list" onClick={() => setListOpen(true)}>
                            View bins
                        </Button>
                        {auth.can.manage && (
                            <Button icon="plus" onClick={() => setEditing({})}>
                                Add bin
                            </Button>
                        )}
                    </>
                }
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Summary" className="grid grid-cols-1 gap-4 min-[420px]:grid-cols-2 xl:grid-cols-5">
                    <StatTile icon="trash" label="Bins" value={bins.length} detail={`${bins.length - offline.length} reporting`} />
                    <StatTile
                        icon="alert"
                        label="Full"
                        value={full.length}
                        status={nearlyFull.length > 0 && <StatusBadge status="warning">{nearlyFull.length} nearly full</StatusBadge>}
                        detail={full.length ? names(full) : 'None need emptying'}
                    />
                    <StatTile icon="clock" label="Full within 24 h" value={soon.length} detail={soon.length ? names(soon) : 'None filling fast'} />
                    <StatTile icon="droplet" label="Strong odour" value={smelly.length} detail={smelly.length ? names(smelly) : 'All bins fresh or moderate'} />
                    <StatTile
                        icon="sensor"
                        label="Offline"
                        value={offline.length}
                        status={unhealthy.length > 0 && <StatusBadge status="warning">{unhealthy.length} need a check</StatusBadge>}
                        detail={offline.length ? names(offline) : 'Every bin is reporting'}
                    />
                </section>

                <Card
                    title="Bin map"
                    subtitle={`${mapMode === 'week' ? 'Average fill over the last 7 days, so busy areas stand out' : 'Live GPS position of each bin, coloured by fill level'}${unlocated ? `. ${unlocated} bin${unlocated === 1 ? ' has' : 's have'} no location yet` : ''}`}
                    actions={<MapModeToggle mode={mapMode} onChange={setMapMode} />}
                >
                    <BinMap bins={bins} className="h-80" mode={mapMode} averages={weekAverages} fillScreen />
                    <MapLegend mode={mapMode} />
                </Card>

                {pendingDevices.length > 0 && (
                    <Card title="Devices waiting to be added" subtitle="These devices report under codes no bin has. Nothing they send is saved until you add them.">
                        <ul className="divide-y divide-hairline text-sm">
                            {pendingDevices.map((device) => (
                                <li key={device.code} className="flex items-center justify-between gap-3 py-2">
                                    <span className="min-w-0">
                                        <span className="block truncate font-mono font-medium text-ink">{device.code}</span>
                                        <span className="block text-xs text-muted">
                                            Last seen {timeAgo(device.lastSeenAt)} · {device.messages} message{device.messages === 1 ? '' : 's'}
                                        </span>
                                    </span>
                                    <Button size="sm" variant="secondary" icon="plus" onClick={() => setEditing({ code: device.code })}>
                                        Add
                                    </Button>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}

                {rejectedDevices.length > 0 && (
                    <Card
                        title="Rejected device connections"
                        subtitle="Devices that posted readings with a missing, wrong or replaced token. Flash them with the token from their bin's page."
                    >
                        <ul className="divide-y divide-hairline text-sm">
                            {rejectedDevices.map((device) => (
                                <li key={device.ip} className="flex flex-wrap items-center justify-between gap-3 py-2">
                                    <span className="min-w-0">
                                        <span className="block font-mono font-medium text-ink tabular-nums">{device.ip}</span>
                                        <span className="block truncate text-xs text-muted">
                                            {device.reason} · last tried {timeAgo(device.lastSeenAt)} · {device.attempts} attempt{device.attempts === 1 ? '' : 's'}
                                            {device.userAgent && ` · ${device.userAgent}`}
                                        </span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </Card>
                )}
            </div>

            <Drawer
                open={listOpen}
                onClose={() => setListOpen(false)}
                size="xl"
                title="All bins"
                description={`${bins.length} bin${bins.length === 1 ? '' : 's'}${bins.length !== allBins.length ? ' matching the zone and waste type filters' : ''} · ${full.length} full · ${offline.length} offline`}
                actions={
                    auth.can.manage && (
                        <Button size="sm" icon="plus" onClick={() => setEditing({})}>
                            Add bin
                        </Button>
                    )
                }
            >
                <BinTable bins={bins} now={now} onEdit={setEditing} />
            </Drawer>

            <BinFormModal open={editing !== null} bin={editing?.id ? editing : null} initialCode={editing?.code ?? ''} zones={zones} devices={devices} onClose={() => setEditing(null)} />
        </>
    );
}

Bins.layout = (page) => <AppLayout>{page}</AppLayout>;
