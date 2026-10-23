import { Head, router } from '@inertiajs/react';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import PageHeader from '../../Components/PageHeader';
import Card, { EmptyState } from '../../Components/ui/Card';
import { Select } from '../../Components/ui/Form';
import Pagination from '../../Components/ui/Pagination';
import AppLayout from '../../Layouts/AppLayout';

export default function AuditLog({ entries, actions, filters }) {
    const filter = (action) => router.get('/audit-log', { action: action || undefined }, { preserveState: true, replace: true });

    return (
        <>
            <Head title="Audit log" />

            <PageHeader
                title="Audit log"
                subtitle="Sign-ins, alert responses, exports and every change to users, rooms and settings."
                actions={
                    <Select aria-label="Filter by action" value={filters.action ?? ''} onChange={(e) => filter(e.target.value)} className="sm:w-64">
                        <option value="">All actions</option>
                        {actions.map((action) => (
                            <option key={action} value={action}>
                                {action}
                            </option>
                        ))}
                    </Select>
                }
            />

            <Card padded={false}>
                {entries.data.length === 0 ? (
                    <div className="p-4 sm:p-5">
                        <EmptyState title="Nothing logged yet" />
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full min-w-[680px] text-left text-sm">
                            <thead className="text-xs text-muted">
                                <tr className="border-b border-hairline">
                                    <th className="px-4 py-2 font-medium sm:px-5">When</th>
                                    <th className="px-3 py-2 font-medium">Who</th>
                                    <th className="px-3 py-2 font-medium">What</th>
                                    <th className="px-3 py-2 font-medium">Action</th>
                                    <th className="px-4 py-2 font-medium sm:px-5">IP address</th>
                                </tr>
                            </thead>
                            <tbody>
                                {entries.data.map((entry) => (
                                    <tr key={entry.id} className="border-b border-hairline last:border-0">
                                        <td className="px-4 py-2.5 whitespace-nowrap text-ink-2 sm:px-5" title={formatDateTime(entry.at)}>
                                            {timeAgo(entry.at)}
                                        </td>
                                        <td className="px-3 py-2.5 font-medium text-ink">{entry.user}</td>
                                        <td className="px-3 py-2.5 text-ink-2">{entry.description}</td>
                                        <td className="px-3 py-2.5">
                                            <code className="rounded bg-wash px-1.5 py-0.5 text-xs text-ink-2">{entry.action}</code>
                                        </td>
                                        <td className="px-4 py-2.5 text-xs text-muted tabular-nums sm:px-5">{entry.ip ?? '—'}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </Card>

            <Pagination paginator={entries} />
        </>
    );
}

AuditLog.layout = (page) => <AppLayout>{page}</AppLayout>;
