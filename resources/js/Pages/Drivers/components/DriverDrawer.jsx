import { Link } from '@inertiajs/react';
import { formatDateTime } from '../../../Components/Dashboard/time';
import Button from '../../../Components/ui/Button';
import Drawer from '../../../Components/ui/Drawer';
import { km } from '../../Shifts/Index';
import ShiftStatus from './ShiftStatus';
import { EmptyState } from '../../../Components/ui/Card';

/**
 * One driver at a glance in a side panel: contact, truck and zone, the shift running now and
 * their last finished shifts.
 */
export default function DriverDrawer({ driver, position, now, onClose, onEdit }) {
    return (
        <Drawer
            open={driver !== null}
            onClose={onClose}
            size="md"
            title={driver?.name ?? ''}
            description={driver?.email}
            actions={
                driver && (
                    <Button variant="secondary" size="sm" icon="edit" onClick={() => onEdit(driver)}>
                        Edit
                    </Button>
                )
            }
        >
            {driver && (
                <div className="space-y-6 px-5 py-5">
                    <section aria-labelledby="driver-now">
                        <h3 id="driver-now" className="mb-2 text-xs font-semibold tracking-wide text-muted uppercase">
                            Now
                        </h3>
                        <ShiftStatus driver={driver} position={position} now={now} />
                    </section>

                    <dl className="grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                        <Detail label="Phone">{driver.phone ?? <span className="text-muted">Not set</span>}</Detail>
                        <Detail label="Truck">{driver.truckName ?? <span className="text-muted">No truck</span>}</Detail>
                        <Detail label="Zone">{driver.zoneName ?? 'Every zone'}</Detail>
                        <Detail label="Driver app">{driver.devices ? `Signed in on ${driver.devices} device${driver.devices === 1 ? '' : 's'}` : 'Not signed in'}</Detail>
                        <Detail label="Emptied today">{driver.collectedToday}</Detail>
                        <Detail label="Account created">{driver.createdAt ? formatDateTime(driver.createdAt) : '—'}</Detail>
                    </dl>

                    <section aria-labelledby="driver-shifts">
                        <div className="mb-2 flex items-center justify-between">
                            <h3 id="driver-shifts" className="text-xs font-semibold tracking-wide text-muted uppercase">
                                Recent shifts
                            </h3>
                            <Link href={`/shifts?driver=${driver.id}`} className="text-xs font-medium text-accent-soft-ink hover:underline">
                                All shifts
                            </Link>
                        </div>
                        {driver.recentShifts.length === 0 ? (
                            <EmptyState compact icon="route" title="No finished shifts yet">
                                Shifts show here after the driver ends one in the app.
                            </EmptyState>
                        ) : (
                            <ul className="divide-y divide-hairline rounded-md border border-hairline">
                                {driver.recentShifts.map((shift) => (
                                    <li key={shift.id}>
                                        <Link href={`/shifts/${shift.id}`} className="flex items-center justify-between gap-3 px-3 py-2.5 text-sm hover:bg-wash">
                                            <span>
                                                <span className="block text-ink">{formatDateTime(shift.startedAt)}</span>
                                                <span className="block text-xs text-muted">{shift.truckName ?? 'Truck removed'}</span>
                                            </span>
                                            <span className="text-right text-xs text-ink-2 tabular-nums">
                                                {km(shift.distanceMetres)}
                                                <span className="block">{shift.collections} emptied</span>
                                            </span>
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>
                </div>
            )}
        </Drawer>
    );
}

function Detail({ label, children }) {
    return (
        <div>
            <dt className="text-xs text-muted">{label}</dt>
            <dd className="mt-0.5 text-ink">{children}</dd>
        </div>
    );
}
