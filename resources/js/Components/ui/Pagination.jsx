import { Link } from '@inertiajs/react';
import Icon from '../Icon';

/**
 * Pager footer for a Laravel paginator: first / previous, numbered pages, next / last, and the
 * range shown on the right.
 */
export default function Pagination({ paginator }) {
    if (!paginator || paginator.last_page <= 1) {
        return null;
    }

    // Laravel's links: the first and last entries are Previous / Next, the rest are pages or "...".
    const pages = (paginator.links ?? []).slice(1, -1);
    const isFirst = paginator.current_page <= 1;
    const isLast = paginator.current_page >= paginator.last_page;

    return (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-table-head-border bg-surface px-3 py-2.5">
            <nav className="flex items-center gap-1" aria-label="Pagination">
                <NavButton href={paginator.first_page_url} disabled={isFirst} label="First page">
                    <Icon name="arrowLeft" className="size-4" />
                </NavButton>
                <NavButton href={paginator.prev_page_url} disabled={isFirst} label="Previous page">
                    <Icon name="arrowLeft" className="size-3.5" />
                </NavButton>

                <div className="mx-1 hidden items-center gap-1 sm:flex">
                    {pages.map((page, index) =>
                        page.url === null ? (
                            <span key={`gap-${index}`} className="w-8 text-center text-[13px] text-muted">
                                …
                            </span>
                        ) : (
                            <Link
                                key={page.label}
                                href={page.url}
                                preserveScroll
                                aria-current={page.active ? 'page' : undefined}
                                className={`inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-[13px] font-medium tabular-nums transition-colors ${
                                    page.active ? 'bg-accent text-accent-ink' : 'text-ink-2 hover:bg-wash hover:text-ink'
                                }`}
                            >
                                {page.label}
                            </Link>
                        ),
                    )}
                </div>
                <span className="px-2 text-[13px] text-ink-2 tabular-nums sm:hidden">
                    {paginator.current_page} / {paginator.last_page}
                </span>

                <NavButton href={paginator.next_page_url} disabled={isLast} label="Next page">
                    <Icon name="arrowRight" className="size-3.5" />
                </NavButton>
                <NavButton href={paginator.last_page_url} disabled={isLast} label="Last page">
                    <Icon name="arrowRight" className="size-4" />
                </NavButton>
            </nav>

            <span className="text-[13px] text-ink tabular-nums">
                {paginator.from}–{paginator.to} of {paginator.total}
            </span>
        </div>
    );
}

function NavButton({ href, disabled, label, children }) {
    return (
        <Link
            href={href ?? '#'}
            preserveScroll
            aria-label={label}
            title={label}
            className={`inline-flex size-8 items-center justify-center rounded-md text-muted transition-colors hover:bg-wash hover:text-ink ${
                disabled ? 'pointer-events-none opacity-40' : ''
            }`}
        >
            {children}
        </Link>
    );
}
