import { formatDateTime } from '../../../Components/Dashboard/time';
import Button from '../../../Components/ui/Button';
import Drawer from '../../../Components/ui/Drawer';
import ShiftDetails from './ShiftDetails';

/**
 * One shift in a side panel over the shifts list, with a link to its own page.
 */
export default function ShiftDrawer({ selected, onClose }) {
    const shift = selected?.shift;

    return (
        <Drawer
            open={selected !== null}
            onClose={onClose}
            size="xl"
            title={shift ? `${shift.driver ?? 'Driver'} · ${shift.truck ?? 'Truck'}` : ''}
            description={shift && `${formatDateTime(shift.startedAt)} → ${shift.endedAt ? formatDateTime(shift.endedAt) : 'still running'}`}
            actions={
                shift && (
                    <Button variant="secondary" size="sm" href={`/shifts/${shift.id}`}>
                        Open page
                    </Button>
                )
            }
        >
            {selected && (
                <div className="px-5 py-5">
                    <ShiftDetails {...selected} />
                </div>
            )}
        </Drawer>
    );
}
