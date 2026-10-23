import { Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import Icon from '../Components/Icon';
import Logo from '../Components/Logo';

const NAV = [
    { href: '/', label: 'Dashboard', icon: 'overview', ranged: true },
    { href: '/activity', label: 'Motion activity', icon: 'activity', ranged: true },
    { href: '/environment', label: 'Environment', icon: 'thermometer', ranged: true },
    { href: '/routine', label: 'Daily routine', icon: 'clock', ranged: true },
    { href: '/sensors', label: 'Sensors', icon: 'sensor' },
];

/**
 * Authenticated shell: fixed sidebar on large screens, slide-over drawer on smaller ones.
 */
export default function AppLayout({ children }) {
    const [drawerOpen, setDrawerOpen] = useState(false);
    const { url } = usePage();
    const path = url.split('?')[0];
    const active = NAV.find((n) => n.href === path)?.href;

    // Close the drawer after navigating to another page.
    useEffect(() => setDrawerOpen(false), [path]);

    useEffect(() => {
        if (!drawerOpen) return;

        const onKey = (e) => e.key === 'Escape' && setDrawerOpen(false);
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';

        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
        };
    }, [drawerOpen]);

    return (
        <div className="min-h-screen bg-page">
            {/* Desktop sidebar */}
            <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-hairline bg-surface lg:block">
                <Sidebar active={active} />
            </aside>

            {/* Mobile drawer */}
            <div className={`fixed inset-0 z-40 lg:hidden ${drawerOpen ? '' : 'pointer-events-none'}`} aria-hidden={!drawerOpen}>
                <div
                    className={`absolute inset-0 bg-black/40 transition-opacity ${drawerOpen ? 'opacity-100' : 'opacity-0'}`}
                    onClick={() => setDrawerOpen(false)}
                />
                <aside
                    className={`absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-xl transition-transform ${
                        drawerOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
                >
                    <button
                        type="button"
                        onClick={() => setDrawerOpen(false)}
                        className="absolute top-5 right-4 rounded-md p-1.5 text-ink-2 hover:bg-wash"
                        aria-label="Close menu"
                    >
                        <Icon name="close" />
                    </button>
                    <Sidebar active={active} />
                </aside>
            </div>

            <div className="lg:pl-64">
                <header className="sticky top-0 z-20 border-b border-hairline bg-surface/90 backdrop-blur">
                    <div className="flex h-16 items-center gap-3 px-4 sm:px-6 lg:px-8">
                        <button
                            type="button"
                            onClick={() => setDrawerOpen(true)}
                            className="-ml-1.5 rounded-md p-1.5 text-ink-2 hover:bg-wash lg:hidden"
                            aria-label="Open menu"
                        >
                            <Icon name="menu" />
                        </button>
                        <Logo className="lg:hidden" />

                        <div className="ml-auto flex items-center gap-2 sm:gap-3">
                            <LiveIndicator />
                            <UserMenu />
                        </div>
                    </div>
                </header>

                <main className="px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
            </div>
        </div>
    );
}

function Sidebar({ active }) {
    // Carry the selected range across the ranged pages.
    const range = new URLSearchParams(usePage().url.split('?')[1] ?? '').get('range');

    return (
        <div className="flex h-full flex-col">
            <div className="flex h-16 items-center px-5">
                <Link href="/">
                    <Logo />
                </Link>
            </div>

            <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Main">
                <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Monitoring</p>
                {NAV.map((item) => (
                    <Link
                        key={item.href}
                        href={item.ranged && range ? `${item.href}?range=${range}` : item.href}
                        prefetch
                        aria-current={active === item.href ? 'page' : undefined}
                        className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                            active === item.href
                                ? 'bg-accent-soft font-semibold text-accent-soft-ink'
                                : 'text-ink-2 hover:bg-wash hover:text-ink'
                        }`}
                    >
                        <Icon name={item.icon} className="size-[18px]" />
                        {item.label}
                    </Link>
                ))}
            </nav>

            <div className="m-3 rounded-lg bg-accent-soft p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-accent-soft-ink">
                    <Icon name="shield" className="size-4" />
                    Privacy first
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-2">
                    Ambient sensors only. No cameras or microphones, so daily life stays private.
                </p>
            </div>
        </div>
    );
}

function LiveIndicator() {
    return (
        <span className="hidden items-center gap-2 rounded-full border border-hairline px-3 py-1 text-xs font-medium text-ink-2 sm:inline-flex">
            <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--status-good)] opacity-60 motion-reduce:hidden" />
                <span className="relative inline-flex size-2 rounded-full bg-[var(--status-good)]" />
            </span>
            Live
        </span>
    );
}

function UserMenu() {
    const { auth } = usePage().props;
    const [open, setOpen] = useState(false);
    const ref = useRef(null);

    useEffect(() => {
        if (!open) return;

        const onClick = (e) => !ref.current?.contains(e.target) && setOpen(false);
        const onKey = (e) => e.key === 'Escape' && setOpen(false);
        document.addEventListener('mousedown', onClick);
        document.addEventListener('keydown', onKey);

        return () => {
            document.removeEventListener('mousedown', onClick);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    const user = auth.user;
    const initials = user.name
        .split(/\s+/)
        .map((part) => part[0])
        .slice(0, 2)
        .join('')
        .toUpperCase();

    return (
        <div className="relative" ref={ref}>
            <button
                type="button"
                onClick={() => setOpen((o) => !o)}
                aria-expanded={open}
                aria-haspopup="menu"
                className="flex items-center gap-2 rounded-full p-0.5 pr-2 hover:bg-wash"
            >
                <span className="grid size-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-ink">
                    {initials}
                </span>
                <span className="hidden text-sm font-medium text-ink md:block">{user.name}</span>
                <Icon name="chevronDown" className="size-4 text-muted" />
            </button>

            {open && (
                <div role="menu" className="absolute right-0 mt-2 w-64 overflow-hidden rounded-lg border border-hairline bg-surface shadow-lg">
                    <div className="border-b border-hairline px-4 py-3">
                        <p className="text-sm font-semibold text-ink">{user.name}</p>
                        <p className="truncate text-xs text-ink-2">{user.email}</p>
                    </div>
                    <Link
                        href="/logout"
                        method="post"
                        as="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-ink-2 hover:bg-wash hover:text-ink"
                    >
                        <Icon name="logout" className="size-4" />
                        Sign out
                    </Link>
                </div>
            )}
        </div>
    );
}
