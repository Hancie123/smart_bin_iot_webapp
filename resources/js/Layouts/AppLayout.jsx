import { Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { timeAgo } from '../Components/Dashboard/time';
import Icon from '../Components/Icon';
import Logo from '../Components/Logo';
import Toaster from '../Components/ui/Toaster';
import LiveProvider, { useLive } from '../live/LiveProvider';
import { useTheme } from '../theme';

const NAV = [
    {
        group: 'Monitoring',
        items: [
            { href: '/', label: 'Dashboard', icon: 'overview', ranged: true },
            { href: '/floor-plan', label: 'Floor plan', icon: 'map' },
            { href: '/alerts', label: 'Alerts', icon: 'bell', badge: 'alertCount' },
            { href: '/activity', label: 'Motion activity', icon: 'activity', ranged: true },
            { href: '/environment', label: 'Environment', icon: 'thermometer', ranged: true },
            { href: '/routine', label: 'Daily routine', icon: 'clock', ranged: true },
            { href: '/sleep', label: 'Sleep & night', icon: 'moon' },
        ],
    },
    {
        group: 'Reports',
        items: [
            { href: '/reports/daily', label: 'Daily summary', icon: 'report', match: '/reports' },
            { href: '/export', label: 'Export data', icon: 'download' },
        ],
    },
    {
        group: 'Manage',
        items: [
            { href: '/sensors', label: 'Sensors', icon: 'sensor' },
            { href: '/rooms', label: 'Rooms', icon: 'home', admin: true },
            { href: '/users', label: 'Users', icon: 'users', admin: true },
            { href: '/settings', label: 'Settings', icon: 'settings', admin: true },
            { href: '/audit-log', label: 'Audit log', icon: 'list', admin: true },
        ],
    },
];

/**
 * Authenticated shell: fixed sidebar on large screens, slide-over drawer on smaller ones, with
 * the live connection, toasts and alert bell available to every page.
 */
export default function AppLayout({ children }) {
    return (
        <Toaster>
            <LiveProvider>
                <Shell>{children}</Shell>
            </LiveProvider>
        </Toaster>
    );
}

function Shell({ children }) {
    const [drawerOpen, setDrawerOpen] = useState(false);
    const { url } = usePage();
    const path = url.split('?')[0];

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
            <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 border-r border-hairline bg-surface lg:block print:hidden">
                <Sidebar path={path} />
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
                        className="absolute top-5 right-4 z-10 rounded-md p-1.5 text-ink-2 hover:bg-wash"
                        aria-label="Close menu"
                    >
                        <Icon name="close" />
                    </button>
                    <Sidebar path={path} />
                </aside>
            </div>

            <div className="lg:pl-64 print:pl-0">
                <header className="sticky top-0 z-20 border-b border-hairline bg-surface/90 backdrop-blur print:hidden">
                    <div className="flex h-16 items-center gap-2 px-4 sm:gap-3 sm:px-6 lg:px-8">
                        <button
                            type="button"
                            onClick={() => setDrawerOpen(true)}
                            className="-ml-1.5 rounded-md p-1.5 text-ink-2 hover:bg-wash lg:hidden"
                            aria-label="Open menu"
                        >
                            <Icon name="menu" />
                        </button>
                        <Logo className="lg:hidden" withText={false} />

                        <div className="ml-auto flex items-center gap-1.5 sm:gap-3">
                            <CollectorStatus />
                            <AlertBell />
                            <UserMenu />
                        </div>
                    </div>
                </header>

                <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
            </div>
        </div>
    );
}

function Sidebar({ path }) {
    const { auth, alertCount } = usePage().props;
    const badges = { alertCount };
    // Carry the selected range across the ranged pages.
    const range = new URLSearchParams(usePage().url.split('?')[1] ?? '').get('range');

    return (
        <div className="flex h-full flex-col">
            <div className="flex h-16 shrink-0 items-center px-5">
                <Link href="/">
                    <Logo />
                </Link>
            </div>

            <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label="Main">
                {NAV.map((section) => {
                    const items = section.items.filter((item) => !item.admin || auth.can.manage);

                    return (
                        <div key={section.group}>
                            <p className="px-3 pb-1.5 text-[11px] font-semibold tracking-wider text-muted uppercase">{section.group}</p>
                            <div className="space-y-0.5">
                                {items.map((item) => {
                                    const active = item.match ? path.startsWith(item.match) : path === item.href;
                                    const badge = item.badge ? badges[item.badge] : 0;

                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.ranged && range ? `${item.href}?range=${range}` : item.href}
                                            aria-current={active ? 'page' : undefined}
                                            className={`flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                                                active ? 'bg-accent-soft font-semibold text-accent-soft-ink' : 'text-ink-2 hover:bg-wash hover:text-ink'
                                            }`}
                                        >
                                            <Icon name={item.icon} className="size-[18px]" />
                                            <span className="flex-1">{item.label}</span>
                                            {badge > 0 && (
                                                <span className="rounded-full bg-[var(--status-critical)] px-1.5 py-0.5 text-[11px] leading-none font-semibold text-white tabular-nums">
                                                    {badge > 99 ? '99+' : badge}
                                                </span>
                                            )}
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>
                    );
                })}
            </nav>

            <div className="m-3 rounded-lg bg-accent-soft p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-accent-soft-ink">
                    <Icon name="shield" className="size-4" />
                    Privacy first
                </div>
                <p className="mt-1 text-xs leading-relaxed text-ink-2">Ambient sensors only. No cameras or microphones, so daily life stays private.</p>
            </div>
        </div>
    );
}

/**
 * One pill for "is data flowing": the MQTT collector's heartbeat plus the live socket.
 */
function CollectorStatus() {
    const { collector } = usePage().props;
    const { connected } = useLive();

    const state = !collector?.online
        ? { label: 'Collector offline', dot: 'var(--status-critical)', pulse: false }
        : connected
          ? { label: 'Live', dot: 'var(--status-good)', pulse: true }
          : { label: 'Updating every 30s', dot: 'var(--status-warning)', pulse: false };

    const title = collector?.heartbeatAt
        ? `Collector last checked in ${timeAgo(collector.heartbeatAt)}${collector.lastMessageAt ? `, last reading ${timeAgo(collector.lastMessageAt)}` : ''}`
        : 'The MQTT collector has not checked in yet';

    return (
        <Link
            href="/sensors"
            title={title}
            className="inline-flex items-center gap-2 rounded-full border border-hairline px-2.5 py-1 text-xs font-medium text-ink-2 hover:bg-wash sm:px-3"
        >
            <span className="relative flex size-2">
                {state.pulse && <span className="absolute inline-flex size-full animate-ping rounded-full opacity-60 motion-reduce:hidden" style={{ background: state.dot }} />}
                <span className="relative inline-flex size-2 rounded-full" style={{ background: state.dot }} />
            </span>
            <span className="hidden sm:inline">{state.label}</span>
        </Link>
    );
}

function AlertBell() {
    const { alertCount } = usePage().props;

    return (
        <Link href="/alerts" className="relative rounded-md p-2 text-ink-2 hover:bg-wash hover:text-ink" aria-label={`Alerts, ${alertCount} need attention`}>
            <Icon name="bell" className="size-5" />
            {alertCount > 0 && (
                <span className="absolute top-1 right-1 grid min-w-4 place-items-center rounded-full bg-[var(--status-critical)] px-1 text-[10px] leading-4 font-semibold text-white tabular-nums">
                    {alertCount > 9 ? '9+' : alertCount}
                </span>
            )}
        </Link>
    );
}

const ROLE_LABELS = { admin: 'Admin', carer: 'Carer', family: 'Family member' };

function UserMenu() {
    const { auth } = usePage().props;
    const [open, setOpen] = useState(false);
    const [theme, setTheme] = useTheme();
    const [permission, setPermission] = useState(() => ('Notification' in window ? Notification.permission : 'unsupported'));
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
                className="flex items-center gap-2 rounded-full p-0.5 pr-1.5 hover:bg-wash sm:pr-2"
            >
                <span className="grid size-8 place-items-center rounded-full bg-accent text-xs font-semibold text-accent-ink">{initials}</span>
                <span className="hidden text-sm font-medium text-ink md:block">{user.name}</span>
                <Icon name="chevronDown" className="size-4 text-muted" />
            </button>

            {open && (
                <div role="menu" className="absolute right-0 mt-2 w-72 overflow-hidden rounded-lg border border-hairline bg-surface shadow-lg">
                    <div className="border-b border-hairline px-4 py-3">
                        <p className="text-sm font-semibold text-ink">{user.name}</p>
                        <p className="truncate text-xs text-ink-2">{user.email}</p>
                        <p className="mt-1.5 inline-block rounded-full bg-wash px-2 py-0.5 text-[11px] font-medium text-ink-2">{ROLE_LABELS[user.role]}</p>
                    </div>

                    <div className="border-b border-hairline px-4 py-3">
                        <p className="mb-2 text-xs font-medium text-muted">Theme</p>
                        <div className="grid grid-cols-3 gap-1 rounded-md bg-wash p-1" role="radiogroup" aria-label="Theme">
                            {[
                                ['light', 'sun', 'Light'],
                                ['dark', 'moon', 'Dark'],
                                ['system', 'monitor', 'System'],
                            ].map(([value, icon, label]) => (
                                <button
                                    key={value}
                                    type="button"
                                    role="radio"
                                    aria-checked={theme === value}
                                    onClick={() => setTheme(value)}
                                    className={`flex items-center justify-center gap-1.5 rounded px-2 py-1.5 text-xs ${
                                        theme === value ? 'bg-surface font-semibold text-ink shadow-sm' : 'text-ink-2 hover:text-ink'
                                    }`}
                                >
                                    <Icon name={icon} className="size-3.5" />
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>

                    {permission !== 'unsupported' && (
                        <div className="border-b border-hairline px-4 py-3">
                            {permission === 'granted' ? (
                                <p className="flex items-center gap-2 text-xs text-ink-2">
                                    <Icon name="check" className="size-4 text-[var(--status-good)]" />
                                    Desktop alerts are on for this browser
                                </p>
                            ) : permission === 'denied' ? (
                                <p className="text-xs text-muted">Desktop alerts are blocked in this browser's site settings.</p>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => Notification.requestPermission().then(setPermission)}
                                    className="flex w-full items-center gap-2 text-left text-sm text-ink-2 hover:text-ink"
                                >
                                    <Icon name="bell" className="size-4" />
                                    Enable desktop alerts
                                </button>
                            )}
                        </div>
                    )}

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
