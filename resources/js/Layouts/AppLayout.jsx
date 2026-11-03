import { Link, usePage } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import DeviceTokenModal from '../Components/Bins/DeviceTokenModal';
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
            { href: '/', label: 'Dashboard', icon: 'overview' },
            { href: '/bins', label: 'Bins', icon: 'trash' },
            { href: '/devices', label: 'Devices', icon: 'sensor', admin: true },
            { href: '/alerts', label: 'Alerts', icon: 'bell', badge: 'alertCount' },
            { href: '/bin-reports', label: 'Bin reports', icon: 'report', badge: 'openReports', admin: true },
            { href: '/incidents', label: 'Incidents', icon: 'siren', badge: 'openIncidents', admin: true },
            { href: '/dispatch', label: 'Dispatch', icon: 'message', badge: 'unreadMessages', admin: true },
        ],
    },
    {
        group: 'Collection',
        items: [
            { href: '/today', label: 'Today', icon: 'check', respond: true },
            { href: '/routes', label: 'Routes', icon: 'route' },
            { href: '/collections', label: 'Collection log', icon: 'list' },
        ],
    },
    {
        group: 'Reports',
        items: [
            { href: '/reports/daily', label: 'Daily summary', icon: 'report', match: '/reports' },
            { href: '/export', label: 'Export data', icon: 'download', respond: true },
        ],
    },
    {
        group: 'Manage',
        items: [
            { href: '/drivers', label: 'Drivers', icon: 'users', admin: true },
            { href: '/trucks', label: 'Trucks', icon: 'truck', admin: true },
            { href: '/shifts', label: 'Shifts', icon: 'route', admin: true },
            { href: '/zones', label: 'Zones', icon: 'map', admin: true },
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
                <DeviceTokenModal />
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
            <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 border-r border-hairline bg-surface lg:block print:hidden">
                <Sidebar path={path} />
            </aside>

            {/* Mobile drawer */}
            <div className={`fixed inset-0 z-40 lg:hidden ${drawerOpen ? '' : 'pointer-events-none'}`} aria-hidden={!drawerOpen}>
                <div
                    className={`absolute inset-0 bg-black/40 backdrop-blur-[2px] transition-opacity ${drawerOpen ? 'opacity-100' : 'opacity-0'}`}
                    onClick={() => setDrawerOpen(false)}
                />
                <aside
                    className={`absolute inset-y-0 left-0 w-72 max-w-[85vw] bg-surface shadow-2xl transition-transform duration-200 ${
                        drawerOpen ? 'translate-x-0' : '-translate-x-full'
                    }`}
                >
                    <button
                        type="button"
                        onClick={() => setDrawerOpen(false)}
                        className="absolute top-3.5 right-3 z-10 rounded-md p-1.5 text-muted hover:bg-wash hover:text-ink"
                        aria-label="Close menu"
                    >
                        <Icon name="close" className="size-4" />
                    </button>
                    <Sidebar path={path} />
                </aside>
            </div>

            <div className="lg:pl-60 print:pl-0">
                <div className="sticky top-0 z-20 border-b border-hairline bg-surface print:hidden">
                    <header className="flex h-14 items-center gap-3 px-4 sm:px-6">
                        <button
                            type="button"
                            onClick={() => setDrawerOpen(true)}
                            className="-ml-1.5 rounded-md p-1.5 text-ink-2 hover:bg-wash hover:text-ink lg:hidden"
                            aria-label="Open menu"
                        >
                            <Icon name="menu" className="size-5" />
                        </button>

                        <Breadcrumb path={path} />

                        <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
                            <CollectorStatus />
                            <span className="mx-1.5 hidden h-5 w-px bg-hairline sm:block" aria-hidden="true" />
                            <AlertBell />
                            <UserMenu />
                        </div>
                    </header>
                </div>

                <main className="px-4 py-6 sm:px-6 lg:py-8 print:p-0">{children}</main>
            </div>
        </div>
    );
}

/** The nav entry the current path belongs to, preferring the most specific match. */
function findCurrent(path) {
    let best = null;

    for (const section of NAV) {
        for (const item of section.items) {
            const prefix = item.match ?? item.href;
            const hit = prefix === '/' ? path === '/' : path === prefix || path.startsWith(`${prefix}/`);

            if (hit && (!best || prefix.length > best.prefix.length)) {
                best = { section: section.group, item, prefix };
            }
        }
    }

    return best;
}

function Breadcrumb({ path }) {
    const current = findCurrent(path);

    if (!current) {
        return <Logo className="lg:hidden" withText={false} />;
    }

    return (
        <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
            <span className="hidden text-muted sm:inline">{current.section}</span>
            <span className="hidden text-muted/60 sm:inline" aria-hidden="true">
                /
            </span>
            <span className="truncate font-medium text-ink" aria-current="page">
                {current.item.label}
            </span>
        </nav>
    );
}

function Sidebar({ path }) {
    const { auth, alertCount, openIncidents, openReports, unreadMessages } = usePage().props;
    const badges = { alertCount, openIncidents, openReports, unreadMessages };
    const current = findCurrent(path);

    return (
        <div className="flex h-full flex-col">
            <div className="flex h-14 shrink-0 items-center px-4">
                <Link href="/" className="flex items-center gap-2.5 rounded-md">
                    <Logo withText={false} />
                    <span className="leading-tight">
                        <span className="block text-[15px] font-semibold tracking-tight text-ink">Smart Bin</span>
                        <span className="block text-[11px] text-ink">Waste monitoring</span>
                    </span>
                </Link>
            </div>

            <nav className="flex-1 space-y-6 overflow-y-auto px-3 pt-4 pb-3" aria-label="Main">
                {NAV.map((section) => {
                    const items = section.items.filter((item) => (!item.admin || auth.can.manage) && (!item.respond || auth.can.respond));

                    return (
                        <div key={section.group}>
                            <p className="mb-1 px-2.5 text-xs font-semibold text-ink">{section.group}</p>
                            <ul className="space-y-px">
                                {items.map((item) => {
                                    const active = current?.item === item;
                                    const badge = item.badge ? badges[item.badge] : 0;

                                    return (
                                        <li key={item.href}>
                                            <Link
                                                href={item.href}
                                                aria-current={active ? 'page' : undefined}
                                                className={`group relative flex h-8 items-center gap-2.5 rounded-md px-2.5 text-[13px] transition-colors ${
                                                    active ? 'bg-sidebar-active font-semibold text-ink' : 'text-ink hover:bg-wash'
                                                }`}
                                            >
                                                {active && <span className="absolute inset-y-2 -left-3 w-[3px] rounded-r-full bg-accent" aria-hidden="true" />}
                                                <Icon
                                                    name={item.icon}
                                                    className={`size-4 shrink-0 ${active ? 'text-accent' : 'text-ink'}`}
                                                />
                                                <span className="flex-1 truncate">{item.label}</span>
                                                {badge > 0 && (
                                                    <span className="rounded bg-danger-soft px-1.5 py-px text-[11px] font-semibold text-danger-ink tabular-nums">
                                                        {badge > 99 ? '99+' : badge}
                                                    </span>
                                                )}
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    );
                })}
            </nav>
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
          : { label: 'Updating every 3s', dot: 'var(--status-warning)', pulse: false };

    const title = !collector?.mqtt
        ? collector?.lastMessageAt
            ? `Bins report over HTTPS, last reading ${timeAgo(collector.lastMessageAt)}`
            : 'Bins report over HTTPS; no reading yet'
        : collector?.heartbeatAt
          ? `Collector last checked in ${timeAgo(collector.heartbeatAt)}${collector.lastMessageAt ? `, last reading ${timeAgo(collector.lastMessageAt)}` : ''}`
          : 'The MQTT collector has not checked in yet';

    return (
        <Link
            href="/bins"
            title={title}
            className="inline-flex h-8 items-center gap-2 rounded-md px-2 text-xs font-medium text-ink-2 hover:bg-wash hover:text-ink sm:px-2.5"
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
        <Link
            href="/alerts"
            className="relative grid size-8 place-items-center rounded-md text-ink-2 hover:bg-wash hover:text-ink"
            aria-label={`Alerts, ${alertCount} need attention`}
        >
            <Icon name="bell" className="size-[18px]" />
            {alertCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-[var(--status-critical)] px-1 text-[10px] font-semibold text-white tabular-nums ring-2 ring-page">
                    {alertCount > 9 ? '9+' : alertCount}
                </span>
            )}
        </Link>
    );
}

const ROLE_LABELS = { admin: 'Admin', driver: 'Driver', viewer: 'Viewer' };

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
                className={`flex h-9 items-center gap-2.5 rounded-md pr-1.5 pl-1 hover:bg-wash md:pr-2 ${open ? 'bg-wash' : ''}`}
            >
                <span className="grid size-7 place-items-center rounded-full bg-accent text-[11px] font-semibold text-accent-ink">{initials}</span>
                <span className="hidden text-left leading-tight md:block">
                    <span className="block text-[13px] font-medium text-ink">{user.name}</span>
                    <span className="block text-[11px] text-muted">{ROLE_LABELS[user.role]}</span>
                </span>
                <Icon name="chevronDown" className={`hidden size-3.5 text-muted transition-transform md:block ${open ? 'rotate-180' : ''}`} />
            </button>

            {open && (
                <div role="menu" className="absolute right-0 mt-1.5 w-72 overflow-hidden rounded-lg border border-hairline bg-surface shadow-xl shadow-black/5">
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
