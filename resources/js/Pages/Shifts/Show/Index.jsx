import { Head } from '@inertiajs/react';
import { formatDateTime } from '../../../Components/Dashboard/time';
import PageHeader from '../../../Components/PageHeader';
import Button from '../../../Components/ui/Button';
import AppLayout from '../../../Layouts/AppLayout';
import ShiftDetails from '../components/ShiftDetails';

/**
 * One shift on its own page.
 */
export default function ShiftShow(props) {
    const { shift } = props;

    return (
        <>
            <Head title={`Shift · ${shift.driver ?? ''}`} />

            <PageHeader
                visible
                eyebrow={
                    <Button variant="ghost" size="sm" href="/shifts" icon="arrowLeft" className="mb-1 -ml-3">
                        All shifts
                    </Button>
                }
                title={`${shift.driver ?? 'Driver'} · ${shift.truck ?? 'Truck'}`}
                subtitle={`${formatDateTime(shift.startedAt)} → ${shift.endedAt ? formatDateTime(shift.endedAt) : 'still running'}`}
            />

            <ShiftDetails {...props} />
        </>
    );
}

ShiftShow.layout = (page) => <AppLayout>{page}</AppLayout>;
