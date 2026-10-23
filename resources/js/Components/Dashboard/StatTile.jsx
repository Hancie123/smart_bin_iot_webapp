export default function StatTile({ label, value, detail, status }) {
    return (
        <div className="rounded-xl border border-hairline bg-surface p-4">
            <p className="text-xs text-ink-2">{label}</p>
            <p className="mt-1 text-2xl font-semibold text-ink">{value}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                {status}
                {detail && <span>{detail}</span>}
            </div>
        </div>
    );
}
