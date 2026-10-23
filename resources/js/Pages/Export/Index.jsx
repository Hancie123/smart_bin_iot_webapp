import { Head } from '@inertiajs/react';
import { useState } from 'react';
import PageHeader from '../../Components/PageHeader';
import Card from '../../Components/ui/Card';
import { FormField, TextInput } from '../../Components/ui/Form';
import AppLayout from '../../Layouts/AppLayout';
import DatasetPicker from './components/DatasetPicker';

// Local calendar date as YYYY-MM-DD (toISOString would give the UTC date).
const iso = (date) => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

export default function Export({ datasets, counts, firstDate, timezone }) {
    const today = iso(new Date());
    const [dataset, setDataset] = useState('motion');
    const [from, setFrom] = useState(firstDate ?? iso(new Date(Date.now() - 6 * 86400000)));
    const [to, setTo] = useState(today);

    const presets = [
        ['Last 7 days', iso(new Date(Date.now() - 6 * 86400000))],
        ['Last 30 days', iso(new Date(Date.now() - 29 * 86400000))],
        ...(firstDate ? [['Everything', firstDate]] : []),
    ];

    const href = `/export/download?${new URLSearchParams({ dataset, from, to })}`;
    const valid = from && to && from <= to;

    return (
        <>
            <Head title="Export data" />

            <PageHeader title="Export data" subtitle="Download raw readings or summaries as CSV for analysis in Excel, Python or R." />

            <div className="grid gap-4 sm:gap-6 xl:grid-cols-[1fr_20rem]">
                <Card title="1. Choose the data">
                    <DatasetPicker datasets={datasets} counts={counts} value={dataset} onChange={setDataset} />
                </Card>

                <Card title="2. Choose the dates" subtitle={`Whole days in ${timezone} time`}>
                    <div className="space-y-4">
                        <div className="flex flex-wrap gap-2">
                            {presets.map(([label, start]) => (
                                <button
                                    key={label}
                                    type="button"
                                    onClick={() => {
                                        setFrom(start);
                                        setTo(today);
                                    }}
                                    className={`rounded-full border px-3 py-1 text-xs ${
                                        from === start && to === today ? 'border-[var(--accent)] bg-accent-soft font-semibold text-accent-soft-ink' : 'border-hairline text-ink-2 hover:bg-wash'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                        <div className="grid grid-cols-2 gap-3">
                            <FormField label="From" htmlFor="from">
                                <TextInput id="from" type="date" value={from} max={to} onChange={(e) => setFrom(e.target.value)} />
                            </FormField>
                            <FormField label="To" htmlFor="to">
                                <TextInput id="to" type="date" value={to} min={from} max={today} onChange={(e) => setTo(e.target.value)} />
                            </FormField>
                        </div>
                        {/* A plain link: the browser handles the CSV download, not Inertia. */}
                        <a
                            href={valid ? href : undefined}
                            aria-disabled={!valid}
                            className={`inline-flex h-10 w-full items-center justify-center gap-2 rounded-md bg-accent px-4 text-sm font-semibold text-accent-ink shadow-sm hover:bg-accent-hover ${valid ? '' : 'pointer-events-none opacity-60'}`}
                        >
                            Download CSV
                        </a>
                        <p className="text-xs text-muted">Exports are recorded in the audit log.</p>
                    </div>
                </Card>
            </div>
        </>
    );
}

Export.layout = (page) => <AppLayout>{page}</AppLayout>;
