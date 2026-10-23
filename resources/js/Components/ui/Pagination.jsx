import { Link } from '@inertiajs/react';

/**
 * Prev/next pager for a Laravel paginator, with the position in between.
 */
export default function Pagination({ paginator }) {
    if (!paginator || paginator.last_page <= 1) {
        return null;
    }

    const linkClass = (enabled) =>
        `inline-flex h-9 items-center rounded-md border border-hairline px-3 text-sm ${enabled ? 'text-ink hover:bg-wash' : 'pointer-events-none text-muted opacity-60'}`;

    return (
        <nav className="flex items-center justify-between gap-3 pt-4" aria-label="Pagination">
            <Link href={paginator.prev_page_url ?? '#'} preserveScroll className={linkClass(paginator.prev_page_url)}>
                ← Previous
            </Link>
            <span className="text-xs text-muted">
                {paginator.from}–{paginator.to} of {paginator.total}
            </span>
            <Link href={paginator.next_page_url ?? '#'} preserveScroll className={linkClass(paginator.next_page_url)}>
                Next →
            </Link>
        </nav>
    );
}
