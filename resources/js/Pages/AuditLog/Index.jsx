import { Head, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import { EmptyState } from '../../Components/ui/Card';
import Pagination from '../../Components/ui/Pagination';
import AppLayout from '../../Layouts/AppLayout';

const COLUMNS = ['When', 'User', 'Action', 'Event', 'IP address'];

// Each action is "<area>.<verb>": the area picks the icon, the verb reads as plain words.
const AREAS = {
    alert: { label: 'Alert', icon: 'bell' },
    auth: { label: 'Sign-in', icon: 'lock' },
    bin: { label: 'Bin', icon: 'trash' },
    data: { label: 'Data', icon: 'download' },
    driver: { label: 'Driver', icon: 'users' },
    report: { label: 'Report', icon: 'report' },
    settings: { label: 'Settings', icon: 'settings' },
    shift: { label: 'Shift', icon: 'route' },
    truck: { label: 'Truck', icon: 'truck' },
    user: { label: 'User', icon: 'users' },
};

const VERBS = {
    login: 'Signed in',
    logout: 'Signed out',
    failed: 'Failed sign-in',
    acknowledged_all: 'Acknowledged all',
    test_notification: 'Test notification',
    signed_out: 'Signed out of app',
    password_reset: 'Password reset',
};

// Only changes that add or remove something, and failed sign-ins, get a coloured dot.
const TONES = {
    created: 'var(--status-good)',
    deleted: 'var(--status-critical)',
    failed: 'var(--status-critical)',
};

function describeAction(action) {
    const [area, verb = ''] = action.split('.');

    return {
        area: AREAS[area] ?? { label: area, icon: 'list' },
        verb: VERBS[verb] ?? verb.charAt(0).toUpperCase() + verb.slice(1).replaceAll('_', ' '),
        tone: TONES[verb],
    };
}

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

            <PageHeader title="Audit log" />

            <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-end gap-2 sm:flex-nowrap">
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
                        {actions.map((action) => {
                            const { area, verb } = describeAction(action);

                            return (
                                <option key={action} value={action}>
                                    {area.label}: {verb}
                                </option>
                            );
                        })}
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

                <section className="overflow-hidden border-t border-table-head-border bg-surface">
                    {entries.data.length === 0 && !filtered ? (
                        <EmptyState plain icon="shield" title="Nothing logged yet">
                            Sign-ins and every change to bins, drivers, trucks and settings are recorded here.
                        </EmptyState>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[820px] text-left text-[13px]">
                                <thead className="border-b border-table-head-border bg-table-head-bg text-xs font-semibold tracking-[0.04em] text-table-head-ink uppercase">
                                    <tr>
                                        {COLUMNS.map((label) => (
                                            <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 last:pr-4 sm:first:pl-5 sm:last:pr-5">
                                                {label}
                                            </th>
                                        ))}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-table-row-border [&>tr:nth-child(even)]:bg-table-zebra">
                                    {entries.data.length === 0 && (
                                        <tr>
                                            <td colSpan={COLUMNS.length}>
                                                <EmptyState plain variant="search" icon="shield" title="No matching entries">
                                                    No entries match these filters. Try a wider date range or another area.
                                                </EmptyState>
                                            </td>
                                        </tr>
                                    )}
                                    {entries.data.map((entry) => (
                                        <tr key={entry.id} className="h-10 transition-colors hover:bg-table-hover">
                                            <td className="py-2.5 pr-4 pl-4 whitespace-nowrap sm:pl-5">
                                                <p className="text-ink">{timeAgo(entry.at)}</p>
                                                <p className="mt-0.5 text-xs text-muted tabular-nums">{formatDateTime(entry.at)}</p>
                                            </td>
                                            <td className="px-4 py-2 whitespace-nowrap">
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
                                            <td className="px-4 py-2 whitespace-nowrap">
                                                <ActionCell action={entry.action} />
                                            </td>
                                            <td className="px-4 py-2 text-ink-2">{entry.description}</td>
                                            <td className="py-2.5 pr-4 pl-4 font-mono text-xs whitespace-nowrap text-muted sm:pr-5">{entry.ip ?? '—'}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <Pagination paginator={entries} />
                </section>
            </div>
        </>
    );
}

AuditLog.layout = (page) => <AppLayout>{page}</AppLayout>;

function ActionCell({ action }) {
    const { area, verb, tone } = describeAction(action);

    return (
        <span className="flex items-center gap-2.5" title={action}>
            <span className="grid size-8 shrink-0 place-items-center rounded-md bg-wash text-ink-2 ring-1 ring-hairline ring-inset">
                <Icon name={area.icon} className="size-4" />
            </span>
            <span>
                <span className="flex items-center gap-1.5 font-medium text-ink">
                    {tone && <span className="size-1.5 rounded-full" style={{ background: tone }} />}
                    {verb}
                </span>
                <span className="mt-0.5 block text-xs text-muted">{area.label}</span>
            </span>
        </span>
    );
}

function initials(name) {
    return name
        .split(/\s+/)
        .map((p) => p[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();
}
