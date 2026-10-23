import Icon from '../Icon';

export default function StatTile({ label, value, detail, status, icon }) {
    return (
        <div className="rounded-2xl border border-hairline bg-surface p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3">
                <p className="text-sm text-ink-2">{label}</p>
                {icon && (
                    <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-soft-ink">
                        <Icon name={icon} className="size-[18px]" />
                    </span>
                )}
            </div>
            <p className="mt-1 text-2xl font-semibold tracking-tight text-ink sm:text-[1.7rem]">{value}</p>
            <div className="mt-1.5 flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted">
                {status}
                {detail && <span>{detail}</span>}
            </div>
        </div>
    );
}
