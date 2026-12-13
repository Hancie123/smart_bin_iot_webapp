import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import { EmptyState } from '../../Components/ui/Card';
import { Select } from '../../Components/ui/Form';
import Modal from '../../Components/ui/Modal';
import Pagination from '../../Components/ui/Pagination';
import AppLayout from '../../Layouts/AppLayout';

const KIND_LABELS = { damaged: 'Damaged', overflowing: 'Overflowing', blocked: 'Blocked', other: 'Other problem' };

const STATUSES = [
    { value: 'open', label: 'Open' },
    { value: 'resolved', label: 'Resolved' },
    { value: 'all', label: 'All' },
];

/**
 * Every problem drivers reported at bins from the app, with their photos. Open reports are
 * alerts; resolving one here closes its alert too.
 */
export default function BinReports({ reports, filters, kinds, zones, counts }) {
    const [resolving, setResolving] = useState(null);
    const [photo, setPhoto] = useState(null);

    const filter = (changes) =>
        router.get(
            '/bin-reports',
            Object.fromEntries(Object.entries({ ...filters, ...changes, page: undefined }).filter(([key, value]) => value && !(key === 'status' && value === 'open'))),
            { preserveState: true, preserveScroll: true, replace: true },
        );
    const filtered = Boolean(filters.kind || filters.zone);

    const resolve = (report) =>
        router.post(`/reports/${report.id}/resolve`, {}, { preserveScroll: true, onStart: () => setResolving(report.id), onFinish: () => setResolving(null) });

    return (
        <>
            <Head title="Bin reports" />

            <PageHeader
                title="Bin reports"
                subtitle={
                    counts.open
                        ? `${counts.open} open · ${kinds
                              .filter((kind) => counts.byKind[kind])
                              .map((kind) => `${counts.byKind[kind]} ${KIND_LABELS[kind].toLowerCase()}`)
                              .join(' · ')}`
                        : 'Nothing open'
                }
                actions={
                    <>
                        {filtered && (
                            <Button variant="ghost" icon="close" onClick={() => filter({ kind: undefined, zone: undefined })}>
                                Clear
                            </Button>
                        )}
                        <Select compact aria-label="Filter by problem" value={filters.kind ?? ''} onChange={(e) => filter({ kind: e.target.value })} className="w-full sm:w-44">
                            <option value="">All problems</option>
                            {kinds.map((kind) => (
                                <option key={kind} value={kind}>
                                    {KIND_LABELS[kind] ?? kind}
                                </option>
                            ))}
                        </Select>
                        <Select compact aria-label="Filter by zone" value={filters.zone ?? ''} onChange={(e) => filter({ zone: e.target.value })} className="w-full sm:w-44">
                            <option value="">All zones</option>
                            {zones.map((zone) => (
                                <option key={zone.id} value={zone.id}>
                                    {zone.name}
                                </option>
                            ))}
                        </Select>
                        <div className="flex rounded-md border border-hairline bg-surface p-0.5" role="radiogroup" aria-label="Show">
                            {STATUSES.map((status) => (
                                <button
                                    key={status.value}
                                    type="button"
                                    role="radio"
                                    aria-checked={filters.status === status.value}
                                    onClick={() => filter({ status: status.value })}
                                    className={`h-8 rounded px-3 text-xs font-semibold transition-colors ${filters.status === status.value ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:bg-wash'}`}
                                >
                                    {status.label}
                                </button>
                            ))}
                        </div>
                    </>
                }
            />

            <div className="space-y-4">
                {reports.data.length === 0 ? (
                    filtered ? (
                        <EmptyState variant="search" icon="report" title="No matching reports">
                            Try another problem or zone, or clear the filters.
                        </EmptyState>
                    ) : filters.status === 'open' ? (
                        <EmptyState variant="done" icon="report" title="No open reports">
                            Problems drivers report at a bin from the app, with a photo, appear here.
                        </EmptyState>
                    ) : (
                        <EmptyState icon="report" title="No reports">
                            Nothing has been reported yet.
                        </EmptyState>
                    )
                ) : (
                    <ul className="grid gap-3 lg:grid-cols-2">
                        {reports.data.map((report) => {
                            const label = KIND_LABELS[report.kind] ?? report.kind;

                            return (
                                <li key={report.id} className="flex gap-4 rounded-md border border-hairline bg-surface p-4">
                                    {report.photoUrl ? (
                                        <button type="button" onClick={() => setPhoto(report)} className="shrink-0 rounded-md focus-visible:outline-2 focus-visible:outline-[var(--accent)]" aria-label={`View photo of ${report.bin?.name ?? 'the bin'}`}>
                                            <img src={report.photoUrl} alt="" className="size-28 rounded-md object-cover ring-1 ring-hairline" loading="lazy" />
                                        </button>
                                    ) : (
                                        <span className="grid size-28 shrink-0 place-items-center rounded-md bg-wash text-xs text-muted">No photo</span>
                                    )}

                                    <div className="flex min-w-0 flex-1 flex-col">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-semibold text-ink">{label}</span>
                                            {report.resolvedAt ? (
                                                <StatusBadge status="good">Resolved</StatusBadge>
                                            ) : (
                                                <StatusBadge status={report.kind === 'overflowing' ? 'critical' : 'warning'}>Open</StatusBadge>
                                            )}
                                        </div>
                                        {report.bin && (
                                            <Link href={`/bins/${report.bin.id}`} className="mt-0.5 truncate text-sm text-ink hover:underline">
                                                {report.bin.name}
                                                <span className="text-muted">
                                                    {' '}
                                                    · {report.bin.code}
                                                    {report.bin.zone ? ` · ${report.bin.zone}` : ''}
                                                </span>
                                            </Link>
                                        )}
                                        {report.note && <p className="mt-1 line-clamp-3 text-sm text-ink-2">{report.note}</p>}
                                        <p className="mt-1 text-xs text-muted">
                                            {report.reporter ?? 'A driver'} · <span title={formatDateTime(report.createdAt)}>{timeAgo(report.createdAt)}</span>
                                            {report.resolvedAt && ` · resolved ${timeAgo(report.resolvedAt)}${report.resolvedBy ? ` by ${report.resolvedBy}` : ''}`}
                                        </p>

                                        {!report.resolvedAt && (
                                            <div className="mt-auto flex justify-end pt-3">
                                                <Button size="sm" variant="secondary" icon="check" loading={resolving === report.id} onClick={() => resolve(report)}>
                                                    Resolve
                                                </Button>
                                            </div>
                                        )}
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                )}

                <Pagination paginator={reports} />
            </div>

            <Modal open={photo !== null} onClose={() => setPhoto(null)} title={photo ? `${KIND_LABELS[photo.kind] ?? photo.kind} · ${photo.bin?.name ?? ''}` : ''} description={photo?.note} size="lg">
                {photo && <img src={photo.photoUrl} alt={`Photo of the ${KIND_LABELS[photo.kind] ?? photo.kind} bin`} className="max-h-[70vh] w-full rounded-md object-contain" />}
            </Modal>
        </>
    );
}

BinReports.layout = (page) => <AppLayout>{page}</AppLayout>;
