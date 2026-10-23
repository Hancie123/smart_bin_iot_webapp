export default function ReportStat({ label, value, detail }) {
    return (
        <div className="rounded-xl border border-hairline bg-surface shadow-card p-4 sm:p-5 print:break-inside-avoid">
            <p className="text-xs text-ink-2 sm:text-sm">{label}</p>
            <p className="mt-1 text-xl font-semibold tracking-tight text-ink sm:text-2xl">{value}</p>
            {detail && <p className="mt-1 text-xs text-muted">{detail}</p>}
        </div>
    );
}
