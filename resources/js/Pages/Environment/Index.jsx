import { Head } from '@inertiajs/react';
import { useChartColors } from '../../Components/Dashboard/colors';
import EnvironmentChart from '../../Components/Dashboard/EnvironmentChart';
import { useLiveData, useLocationSlots, useSettings } from '../../Components/Dashboard/hooks';
import RangeSelector from '../../Components/Dashboard/RangeSelector';
import PageHeader from '../../Components/PageHeader';
import AppLayout from '../../Layouts/AppLayout';
import ReadingCard from './components/ReadingCard';

export default function Environment({ range, since, generatedAt, environment, latestEnvironment, sensors }) {
    const colors = useChartColors();
    const coldThreshold = Number(useSettings().cold_threshold);
    const loading = useLiveData();
    const slots = useLocationSlots(sensors, environment);
    const now = new Date(generatedAt).getTime();

    return (
        <>
            <Head title="Environment" />

            <PageHeader
                title="Environment"
                subtitle={`Temperature and humidity in each room. Rooms below ${coldThreshold}°C are flagged.`}
                actions={<RangeSelector range={range} />}
            />

            <div className={`space-y-4 transition-opacity sm:space-y-6 ${loading ? 'opacity-60' : ''}`}>
                <section aria-label="Current readings">
                    {latestEnvironment.length === 0 ? (
                        <div className="rounded-xl border border-hairline bg-surface shadow-card p-6 text-center text-sm text-muted">
                            No temperature sensors have reported yet.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                            {latestEnvironment.map((r) => (
                                <ReadingCard key={r.location} reading={r} now={now} color={colors[slots[r.location]]} />
                            ))}
                        </div>
                    )}
                </section>

                <EnvironmentChart metric="temperature" readings={environment} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
                <EnvironmentChart metric="humidity" readings={environment} since={since} until={generatedAt} range={range} slots={slots} colors={colors} />
            </div>
        </>
    );
}

Environment.layout = (page) => <AppLayout>{page}</AppLayout>;
