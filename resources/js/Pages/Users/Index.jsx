import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import { formatDateTime } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card from '../../Components/ui/Card';
import AppLayout from '../../Layouts/AppLayout';
import UserFormModal, { ROLE_INFO } from './components/UserFormModal';

export default function Users({ users, roles }) {
    const [editing, setEditing] = useState(null);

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
                subtitle="Who can sign in, and what they can do."
                actions={
                    <Button icon="plus" onClick={() => setEditing({})}>
                        Add user
                    </Button>
                }
            />

            <div className="space-y-4 sm:space-y-6">
                <section className="grid gap-3 sm:grid-cols-3">
                    {roles.map((role) => (
                        <div key={role} className="rounded-xl border border-hairline bg-surface shadow-card p-4">
                            <p className="text-sm font-semibold text-ink">{ROLE_INFO[role].label}</p>
                            <p className="mt-1 text-xs text-ink-2">{ROLE_INFO[role].description}</p>
                        </div>
                    ))}
                </section>

                <Card padded={false}>
                    <ul className="divide-y divide-hairline">
                        {users.map((user) => (
                            <li key={user.id} className="flex flex-wrap items-center gap-3 px-4 py-3 sm:px-5">
                                <span className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-soft-ink">
                                    {user.name
                                        .split(/\s+/)
                                        .map((p) => p[0])
                                        .slice(0, 2)
                                        .join('')
                                        .toUpperCase()}
                                </span>
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-sm font-medium text-ink">
                                        {user.name} {user.isSelf && <span className="text-xs font-normal text-muted">(you)</span>}
                                    </p>
                                    <p className="truncate text-xs text-ink-2">{user.email}</p>
                                </div>
                                <span className="rounded-full bg-wash px-2.5 py-1 text-xs font-medium text-ink-2">{ROLE_INFO[user.role].label}</span>
                                <span className="hidden text-xs text-muted md:inline">Added {formatDateTime(user.createdAt)}</span>
                                <div className="flex gap-1">
                                    <button
                                        type="button"
                                        onClick={() => setEditing(user)}
                                        className="grid size-8 place-items-center rounded-md text-muted hover:bg-wash hover:text-ink"
                                        aria-label={`Edit ${user.name}`}
                                    >
                                        <Icon name="edit" className="size-4" />
                                    </button>
                                    {!user.isSelf && (
                                        <button
                                            type="button"
                                            onClick={() => remove(user)}
                                            className="grid size-8 place-items-center rounded-md text-muted hover:bg-wash hover:text-ink"
                                            aria-label={`Delete ${user.name}`}
                                        >
                                            <Icon name="trash" className="size-4" />
                                        </button>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                </Card>
            </div>

            <UserFormModal open={editing !== null} user={editing?.id ? editing : null} roles={roles} onClose={() => setEditing(null)} />
        </>
    );
}

Users.layout = (page) => <AppLayout>{page}</AppLayout>;
