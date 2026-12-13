import { useState } from 'react';
import Icon from '../Icon';

/**
 * Small form primitives sharing one look: label, hint, error, and control styling.
 */
export function FormField({ label, htmlFor, hint, error, className = '', children }) {
    return (
        <div className={className}>
            {label && (
                <label htmlFor={htmlFor} className="mb-1.5 block text-[13px] font-medium text-ink">
                    {label}
                </label>
            )}
            {children}
            {hint && !error && <p className="mt-1.5 text-xs text-muted">{hint}</p>}
            {error && <p className="mt-1.5 text-xs text-danger-ink">{error}</p>}
        </div>
    );
}

export const controlClass = (error) =>
    `h-10 w-full rounded-md border bg-surface px-3.5 text-[13px] text-ink placeholder:text-muted outline-none transition-colors ${
        error ? 'border-[var(--status-critical)]' : 'border-hairline focus:border-[var(--accent)]'
    }`;

export function TextInput({ error, className = '', ...props }) {
    return <input className={`${controlClass(error)} ${className}`} {...props} />;
}

/**
 * Password field with an eye button to show or hide what was typed.
 */
export function PasswordInput({ error, className = '', ...props }) {
    const [visible, setVisible] = useState(false);

    return (
        <div className="relative">
            <input type={visible ? 'text' : 'password'} className={`${controlClass(error)} pr-10 ${className}`} {...props} />
            <button
                type="button"
                onClick={() => setVisible((v) => !v)}
                className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted hover:text-ink-2"
                aria-label={visible ? 'Hide password' : 'Show password'}
                aria-pressed={visible}
            >
                <Icon name={visible ? 'eyeOff' : 'eye'} className="size-[18px]" />
            </button>
        </div>
    );
}

/**
 * Dropdown. `compact` is the 36px toolbar size, level with search boxes and buttons.
 */
export function Select({ error, compact = false, className = '', children, ...props }) {
    const control = compact ? controlClass(error).replace('h-10', 'h-9') : controlClass(error);

    return (
        <select className={`${control} pr-8 ${className}`} {...props}>
            {children}
        </select>
    );
}

export function Toggle({ checked, onChange, label, description, id }) {
    return (
        <label htmlFor={id} className="flex cursor-pointer items-start justify-between gap-4">
            <span>
                <span className="block text-sm font-medium text-ink">{label}</span>
                {description && <span className="mt-0.5 block text-xs text-muted">{description}</span>}
            </span>
            <span className="relative mt-0.5 inline-flex shrink-0">
                <input id={id} type="checkbox" role="switch" checked={checked} onChange={(e) => onChange(e.target.checked)} className="peer sr-only" />
                <span className="h-6 w-11 rounded-full bg-[var(--baseline)] transition-colors peer-checked:bg-accent peer-focus-visible:ring-3 peer-focus-visible:ring-[var(--accent-soft)]" />
                <span className="absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform peer-checked:translate-x-5" />
            </span>
        </label>
    );
}

/**
 * Comma/space separated list of emails edited as one text field.
 */
export function EmailListInput({ value, onChange, error, id, placeholder = 'name@example.com, other@example.com' }) {
    return (
        <TextInput
            id={id}
            value={value.join(', ')}
            onChange={(e) => onChange(e.target.value.split(/[\s,;]+/).filter(Boolean))}
            placeholder={placeholder}
            error={error}
        />
    );
}
