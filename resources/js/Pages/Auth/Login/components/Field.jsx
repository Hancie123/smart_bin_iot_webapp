import Icon from '../../../../Components/Icon';

/**
 * A labelled form field with a leading icon; the input is passed as children.
 */
export default function Field({ label, htmlFor, icon, error, children }) {
    return (
        <div>
            <label htmlFor={htmlFor} className="mb-1.5 block text-sm font-medium text-ink">
                {label}
            </label>
            <div className="relative">
                <span className="pointer-events-none absolute inset-y-0 left-0 grid w-11 place-items-center text-muted">
                    <Icon name={icon} className="size-[18px]" />
                </span>
                {children}
            </div>
            {error && <p className="mt-1.5 text-xs text-danger-ink">{error}</p>}
        </div>
    );
}

export function inputClass(error) {
    return `h-11 w-full rounded-md border bg-surface pl-11 pr-3 text-sm text-ink placeholder:text-muted transition-shadow outline-none focus:ring-3 ${
        error
            ? 'border-[var(--status-critical)] focus:ring-[var(--danger-soft)]'
            : 'border-hairline focus:border-[var(--accent)] focus:ring-[var(--accent-soft)]'
    }`;
}
