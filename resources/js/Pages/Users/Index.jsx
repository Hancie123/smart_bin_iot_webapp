import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import AppLayout from '../../Layouts/AppLayout';
import UserFormModal, { ROLE_INFO } from './components/UserFormModal';

export default function Users({ users, roles, zones }) {
    const [editing, setEditing] = useState(null);
    const [query, setQuery] = useState('');

    // Match name, email, role and zone, so "driver" or part of an address both work.
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean);
    const shown = users.filter((user) => {
        const text = [user.name, user.email, ROLE_INFO[user.role].label, user.zoneName].filter(Boolean).join(' ').toLowerCase();

        return terms.every((term) => text.includes(term));
    });

    const remove = (user) => {
        if (confirm(`Delete ${user.name}'s account? They will no longer be able to sign in.`)) {
            router.delete(`/users/${user.id}`, { preserveScroll: true });
        }
    };

    return (
        <>
            <Head title="Users" />

            <PageHeader
                title="Users"
                actions={
                    <Button icon="plus" onClick={() => setEditing({})}>
                        Add user
                    </Button>
                }
            />

            <div className="space-y-4 sm:space-y-6">
                <section className="grid gap-3 sm:grid-cols-3">
                    {roles.map((role) => (
                        <div key={role} className="rounded-md border border-hairline bg-surface p-4">
                            <p className="text-sm font-semibold text-ink">{ROLE_INFO[role].label}</p>
                            <p className="mt-1 text-xs text-ink-2">{ROLE_INFO[role].description}</p>
                        </div>
                    ))}
                </section>

                <div className="space-y-3">
                    <div className="flex items-center justify-end gap-3">
                        {query && (
                            <p className="mr-auto text-xs text-muted" aria-live="polite">
                                {shown.length} of {users.length} users
                            </p>
                        )}
                        <label className="relative w-full sm:w-72">
                            <span className="sr-only">Search users</span>
                            <Icon name="search" className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted" />
                            <input
                                type="search"
                                value={query}
                                onChange={(e) => setQuery(e.target.value)}
                                placeholder="Search name, email or role"
                                className="h-9 w-full rounded-md border border-hairline bg-surface pr-3 pl-8.5 text-sm text-ink outline-none placeholder:text-muted focus:border-[var(--accent)]"
                            />
                        </label>
                    </div>

                    <section className="overflow-hidden rounded-md border border-hairline bg-surface">
                        <div className="overflow-x-auto">
                            <table className="w-full min-w-[640px] text-left text-sm">
                                <thead className="bg-table-head text-[11px] font-semibold tracking-wide text-white uppercase">
                                    <tr>
                                        {COLUMNS.map((label) => (
                                            <th key={label} scope="col" className="h-10 px-4 font-semibold whitespace-nowrap first:pl-4 sm:first:pl-5">
                                                {label}
                                            </th>
                                        ))}
                                        <th scope="col" className="h-10 w-24 px-4 sm:pr-5">
                                            <span className="sr-only">Actions</span>
                                        </th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-hairline">
                                    {shown.length === 0 && (
                                        <tr>
                                            <td colSpan={COLUMNS.length + 1} className="px-5 py-10 text-center text-sm text-muted">
                                                No users match “{query}”.
                                            </td>
                                        </tr>
                                    )}
                                    {shown.map((user) => (
                                        <tr key={user.id} className="group h-16 transition-colors hover:bg-wash">
                                            <td className="py-2.5 pr-4 pl-4 sm:pl-5">
                                                <div className="flex items-center gap-3">
                                                    <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-ink">
                                                        {initials(user.name)}
                                                    </span>
                                                    <div className="min-w-0">
                                                        <p className="truncate font-medium text-ink">
                                                            {user.name} {user.isSelf && <span className="text-xs font-normal text-muted">(you)</span>}
                                                        </p>
                                                        <p className="mt-0.5 truncate text-xs text-muted">{user.email}</p>
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-4 py-2.5 whitespace-nowrap">
                                                <RolePill role={user.role} />
                                                {user.role === 'driver' && <p className="mt-1 text-xs text-muted">{user.zoneName ?? 'Every zone'}</p>}
                                            </td>
                                            <td className="px-4 py-2.5 whitespace-nowrap">
                                                <p className="text-ink">{timeAgo(user.createdAt)}</p>
                                                <p className="mt-0.5 text-xs text-muted tabular-nums">{formatDateTime(user.createdAt)}</p>
                                            </td>
                                            <td className="px-4 py-2.5 sm:pr-5">
                                                <div className="flex justify-end gap-1 opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditing(user)}
                                                        className="grid size-8 place-items-center rounded-md text-muted hover:bg-surface hover:text-ink"
                                                        aria-label={`Edit ${user.name}`}
                                                    >
                                                        <Icon name="edit" className="size-4" />
                                                    </button>
                                                    {!user.isSelf && (
                                                        <button
                                                            type="button"
                                                            onClick={() => remove(user)}
                                                            className="grid size-8 place-items-center rounded-md text-muted hover:bg-[var(--danger-soft)] hover:text-[var(--danger-ink)]"
                                                            aria-label={`Delete ${user.name}`}
                                                        >
                                                            <Icon name="trash" className="size-4" />
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </section>
                </div>
            </div>

            <UserFormModal open={editing !== null} user={editing?.id ? editing : null} roles={roles} zones={zones} onClose={() => setEditing(null)} />
        </>
    );
}

Users.layout = (page) => <AppLayout>{page}</AppLayout>;

const COLUMNS = ['User', 'Role', 'Added'];

/**
 * Role as a pill: admins in the brand accent, everyone else neutral, always with the label.
 */
function RolePill({ role }) {
    return (
        <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                role === 'admin' ? 'bg-accent-soft text-accent-soft-ink' : 'bg-wash text-ink-2 ring-1 ring-hairline ring-inset'
            }`}
        >
            <Icon name={role === 'admin' ? 'shield' : role === 'driver' ? 'route' : 'users'} className="size-3.5" />
            {ROLE_INFO[role].label}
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
