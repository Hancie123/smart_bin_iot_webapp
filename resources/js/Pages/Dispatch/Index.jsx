import { Head, Link, useForm } from '@inertiajs/react';
import { useEffect, useRef } from 'react';
import StatusBadge from '../../Components/Dashboard/StatusBadge';
import { formatDateTime, timeAgo } from '../../Components/Dashboard/time';
import Icon from '../../Components/Icon';
import PageHeader from '../../Components/PageHeader';
import Button from '../../Components/ui/Button';
import Card, { EmptyState } from '../../Components/ui/Card';
import AppLayout from '../../Layouts/AppLayout';

/**
 * The dispatch inbox: every driver's conversation on the left, the open one on the right with
 * a reply box. Replies reach the driver's phone as a push notification; new driver messages
 * arrive live.
 */
export default function Dispatch({ conversations, selectedId, messages }) {
    const selected = conversations.find((c) => c.id === selectedId) ?? null;

    return (
        <>
            <Head title="Dispatch" />

            <PageHeader title="Dispatch" subtitle="Messages with drivers in the app. Drivers can also call the dispatch number set under Settings › Collection routes." />

            {conversations.length === 0 ? (
                <EmptyState icon="message" title="No drivers yet">
                    Add drivers on the Drivers page; their conversations with dispatch appear here.
                </EmptyState>
            ) : (
                <div className="grid gap-4 lg:grid-cols-[18rem_1fr] sm:gap-6">
                    <Card padded={false} className="lg:max-h-[calc(100vh-12rem)] lg:overflow-y-auto">
                        <ul className="divide-y divide-hairline" aria-label="Conversations">
                            {conversations.map((conversation) => (
                                <li key={conversation.id}>
                                    <Link
                                        href={`/dispatch?driver=${conversation.id}`}
                                        preserveScroll
                                        aria-current={conversation.id === selectedId ? 'true' : undefined}
                                        className={`flex items-start gap-3 px-4 py-3 transition-colors ${conversation.id === selectedId ? 'bg-sidebar-active' : 'hover:bg-wash'}`}
                                    >
                                        <div className="min-w-0 flex-1">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className={`truncate text-sm text-ink ${conversation.unread ? 'font-semibold' : 'font-medium'}`}>{conversation.name}</span>
                                                {conversation.last && <span className="shrink-0 text-[11px] text-muted">{timeAgo(conversation.last.createdAt)}</span>}
                                            </div>
                                            <p className="mt-0.5 truncate text-xs text-ink-2">
                                                {conversation.last ? `${conversation.last.from === 'dispatch' ? 'You: ' : ''}${conversation.last.body}` : 'No messages yet'}
                                            </p>
                                        </div>
                                        {conversation.unread > 0 && (
                                            <span className="mt-0.5 rounded bg-danger-soft px-1.5 py-px text-[11px] font-semibold text-danger-ink tabular-nums">{conversation.unread}</span>
                                        )}
                                    </Link>
                                </li>
                            ))}
                        </ul>
                    </Card>

                    {selected ? (
                        <Thread key={selected.id} driver={selected} messages={messages} />
                    ) : (
                        <EmptyState icon="message" title="No messages yet">
                            Pick a driver to start a conversation. Drivers write from the Dispatch screen in the app.
                        </EmptyState>
                    )}
                </div>
            )}
        </>
    );
}

function Thread({ driver, messages }) {
    const form = useForm({ body: '' });
    const end = useRef(null);

    // Keep the newest message in view as replies and live messages arrive.
    useEffect(() => {
        end.current?.scrollIntoView({ block: 'end' });
    }, [messages.length]);

    const send = (event) => {
        event.preventDefault();
        if (!form.data.body.trim()) return;
        form.post(`/dispatch/${driver.id}/messages`, { preserveScroll: true, onSuccess: () => form.reset() });
    };

    return (
        <Card
            padded={false}
            title={driver.name}
            subtitle={[driver.truck, driver.onShift ? 'On shift' : 'Off duty'].filter(Boolean).join(' · ')}
            actions={
                // A plain link: the shared Button would route tel: through Inertia.
                driver.phone && (
                    <a
                        href={`tel:${driver.phone.replace(/[^\d+]/g, '')}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-md border border-hairline bg-surface px-3 text-xs font-semibold text-ink transition-colors hover:bg-wash"
                    >
                        <Icon name="phone" className="size-3.5" />
                        {driver.phone}
                    </a>
                )
            }
        >
            <div className="flex h-[calc(100vh-16rem)] min-h-96 flex-col">
                <ol className="flex-1 space-y-2 overflow-y-auto px-4 py-4 sm:px-5" aria-label={`Conversation with ${driver.name}`}>
                    {messages.length === 0 && <li className="py-10 text-center text-sm text-muted">No messages yet. Say hello.</li>}
                    {messages.map((message) => {
                        const mine = message.from === 'dispatch';

                        return (
                            <li key={message.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                                <div className={`max-w-[75%] rounded-lg px-3 py-2 text-sm ${mine ? 'bg-accent text-accent-ink' : 'border border-hairline bg-wash text-ink'}`}>
                                    <p className="break-words whitespace-pre-wrap">{message.body}</p>
                                    <p className={`mt-1 text-[11px] ${mine ? 'opacity-75' : 'text-muted'}`} title={formatDateTime(message.createdAt)}>
                                        {mine && message.sender ? `${message.sender} · ` : ''}
                                        {timeAgo(message.createdAt)}
                                        {mine && message.readAt ? ' · Read' : ''}
                                    </p>
                                </div>
                            </li>
                        );
                    })}
                    <li ref={end} aria-hidden="true" />
                </ol>

                <form onSubmit={send} className="flex items-end gap-2 border-t border-hairline p-3 sm:p-4">
                    <label htmlFor="reply" className="sr-only">
                        Reply to {driver.name}
                    </label>
                    <textarea
                        id="reply"
                        rows={2}
                        maxLength={1000}
                        value={form.data.body}
                        onChange={(e) => form.setData('body', e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) send(e);
                        }}
                        placeholder={`Message ${driver.name}… (Enter to send, Shift+Enter for a new line)`}
                        className="min-h-10 w-full flex-1 resize-none rounded-md border border-hairline bg-surface px-3 py-2 text-sm text-ink outline-none placeholder:text-muted focus:border-[var(--accent)] focus:ring-3 focus:ring-[var(--accent-soft)]"
                    />
                    <Button type="submit" icon="send" loading={form.processing} disabled={!form.data.body.trim()}>
                        Send
                    </Button>
                </form>
                {form.errors.body && <p className="px-4 pb-3 text-xs text-danger-ink">{form.errors.body}</p>}
            </div>
            {!driver.onShift && (
                <div className="border-t border-hairline px-4 py-2 sm:px-5">
                    <StatusBadge status="neutral">Off duty: they’ll see your message as a notification.</StatusBadge>
                </div>
            )}
        </Card>
    );
}

Dispatch.layout = (page) => <AppLayout>{page}</AppLayout>;
