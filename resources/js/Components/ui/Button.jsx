import { Link } from '@inertiajs/react';
import Icon from '../Icon';

const SHADOW = 'shadow-[0_1px_2px_rgba(16,24,40,0.05)]';

const VARIANTS = {
    primary: `bg-accent text-accent-ink hover:bg-accent-hover ${SHADOW}`,
    secondary: `border border-hairline bg-surface font-medium text-ink hover:bg-wash ${SHADOW}`,
    ghost: 'text-ink-2 hover:bg-wash hover:text-ink',
    danger: `bg-[var(--status-critical)] text-white hover:opacity-90 ${SHADOW}`,
};

const SIZES = {
    sm: 'h-8 px-3 text-xs gap-1.5',
    md: 'h-9 px-3.5 text-[13px] gap-1.5',
};

/**
 * Button or link styled as a button. Pass `href` to render an Inertia Link.
 */
export default function Button({ variant = 'primary', size = 'md', icon, loading = false, href, className = '', children, ...props }) {
    const classes = `inline-flex shrink-0 items-center justify-center rounded-md font-semibold whitespace-nowrap transition-all active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:pointer-events-none disabled:opacity-60 ${VARIANTS[variant]} ${SIZES[size]} ${className}`;
    const content = (
        <>
            {loading ? (
                <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
            ) : (
                icon && <Icon name={icon} className={size === 'sm' ? 'size-3.5' : 'size-4'} />
            )}
            {children}
        </>
    );

    if (href) {
        return (
            <Link href={href} className={classes} {...props}>
                {content}
            </Link>
        );
    }

    return (
        <button type="button" className={classes} disabled={loading || props.disabled} {...props}>
            {content}
        </button>
    );
}
