import { Head, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import { EmptyState } from '../../Components/ui/Card';
import Pagination from '../../Components/ui/Pagination';
import AppLayout from '../../Layouts/AppLayout';

const COLUMNS = ['When', 'User', 'Event', 'Action', 'IP address'];

export default function AuditLog({ entries, actions, filters }) {
    const [search, setSearch] = useState(filters.search ?? '');
    const first = useRef(true);

    const visit = (params) =>
        router.get('/audit-log', { action: filters.action ?? undefined, search: filters.search ?? undefined, ...params }, { preserveState: true, preserveScroll: true, replace: true });

    // Search runs on the server across every page; wait for a pause in typing before asking.
    useEffect(() => {
        if (first.current) {
            first.current = false;
            return;
        }

        const timer = setTimeout(() => visit({ search: search.trim() || undefined }), 300);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [search]);

    const filtered = Boolean(filters.action || filters.search);

    return (
        <>
            <Head title="Audit log" />

            <PageHeader title="Audit log" subtitle="Sign-ins, alert responses, exports and every change to users, rooms and settings." />

            <div className="space-y-3">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
                    {filtered && (
                        <p className="text-xs text-muted sm:mr-auto" aria-live="polite">
                            {entries.total} matching {entries.total === 1 ? 'entry' : 'entries'}
                        </p>
                    )}
                    <select
                        aria-label="Filter by action"
                        value={filters.action ?? ''}
                        onChange={(e) => visit({ action: e.target.value || undefined })}
                        className="h-9 w-full rounded-md border border-hairline bg-surface px-2.5 text-sm text-ink outline-none focus:border-[var(--accent)] sm:w-56"
                    >
                        <option value="">All actions</option>
                        {actions.map((action) => (
                            <option key={action} value={action}>
                                {action}
                            </option>
                        ))}
                    </select>
                    <label className="relative w-full sm:w-72">
                        <span className="sr-only">Search the audit log</span>
                        <Icon name="search" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Search event, user or IP"
                            className="h-9 w-full rounded-md border border-hairline bg-surface pr-3 pl-8.5 text-sm text-ink outline-none placeholder:text-muted focus:border-[var(--accent)]"
                        />
                    </label>
                </div>

                <section className="overflow-hidden rounded-md border border-hairline bg-surface">
                    {entries.data.length === 0 && !filtered ? (
                        <div className="p-4 sm:p-5">
                            <EmptyState title="Nothing logged yet" />
                        </div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[820px] text-left text-sm">
                                <thead className="bg-table-head text-[11px] font-semibold tracking-wide text-white uppercase">
                                    <tr>
                                        {COLUMNS.map((label) => (
                                            <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5">
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-hairline">
                                    {entries.data.length === 0 && (
                                        <tr>
                                            <td colSpan={COLUMNS.length} className="px-5 py-10 text-center text-sm text-muted">
                                                No entries match these filters.
                                            </td>
                                        </tr>
                                    )}
                                    {entries.data.map((entry) => (
                                        <tr key={entry.id} className="h-16 transition-colors hover:bg-wash">
                                            <td className="py-2.5 pr-4 pl-4 whitespace-nowrap sm:pl-5">
                                                <p className="text-ink">{timeAgo(entry.at)}</p>
                                                <p className="mt-0.5 text-xs text-muted tabular-nums">{formatDateTime(entry.at)}</p>
                                            </td>
                                            <td className="px-4 py-2.5 whitespace-nowrap">
                                                <span className="flex items-center gap-2.5">
                                                    {entry.user === 'System' ? (
                                                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-wash text-ink-2 ring-1 ring-hairline ring-inset">
                                                            <Icon name="settings" className="size-4" />
                                                        </span>
                                                    ) : (
                                                        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-ink">
                                                            {initials(entry.user)}
                                                        </span>
                                                    )}
                                                    <span className="font-medium text-ink">{entry.user}</span>
                                                </span>
                                            </td>
                                            <td className="px-4 py-2.5 text-ink-2">{entry.description}</td>
                                            <td className="px-4 py-2.5 whitespace-nowrap">
                                                <code className="rounded-md bg-wash px-2 py-1 font-mono text-xs text-ink-2 ring-1 ring-hairline ring-inset">{entry.action}</code>
                                            </td>
                                            <td className="py-2.5 pr-4 pl-4 font-mono text-xs whitespace-nowrap text-muted sm:pr-5">{entry.ip ?? '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </section>
            </div>

            <Pagination paginator={entries} />
        </>
    );
}

AuditLog.layout = (page) => <AppLayout>{page}</AppLayout>;

function initials(name) {
    return name
        .split(/\s+/)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}
