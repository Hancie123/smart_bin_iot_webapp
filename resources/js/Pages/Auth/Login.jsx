import { Head, useForm } from '@inertiajs/react';
import { useState } from 'react';
import Icon from '../../Components/Icon';
import Logo from '../../Components/Logo';

const FEATURES = [
    { icon: 'activity', title: 'Room-by-room activity', text: 'Motion patterns from every room, hour by hour.' },
    { icon: 'thermometer', title: 'Comfort monitoring', text: 'Temperature and humidity with cold-room warnings.' },
    { icon: 'shield', title: 'Private by design', text: 'Ambient sensors only. No cameras, no microphones.' },
];

export default function Login() {
    const [showPassword, setShowPassword] = useState(false);
    const form = useForm({ email: '', password: '', remember: false });

    const submit = (e) => {
        e.preventDefault();
        form.post('/login', { onFinish: () => form.reset('password') });
    };

    return (
        <>
            <Head title="Sign in" />

            <div className="grid min-h-screen bg-page lg:grid-cols-[1.05fr_1fr]">
                {/* Brand panel */}
                <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#0e6655] via-[#138d75] to-[#16a085] p-12 text-white lg:flex lg:flex-col">
                    <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-64 w-full opacity-15" viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true">
                        <path d="M0 120h220l30-60 45 120 40-150 35 90h430" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
                    </svg>
                    <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/5" />

                    <Logo inverted />

                    <div className="relative mt-auto mb-auto max-w-md pt-16">
                        <h1 className="text-4xl leading-tight font-semibold tracking-tight">
                            Peace of mind for independent living.
                        </h1>
                        <p className="mt-4 text-base leading-relaxed text-white/80">
                            CareLink turns ambient home sensors into a clear picture of daily routines, so carers can
                            notice changes early.
                        </p>

                        <ul className="mt-10 space-y-5">
                            {FEATURES.map((f) => (
                                <li key={f.title} className="flex gap-4">
                                    <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-white/12 ring-1 ring-white/20">
                                        <Icon name={f.icon} className="size-5" />
                                    </span>
                                    <span>
                                        <span className="block text-sm font-semibold">{f.title}</span>
                                        <span className="block text-sm text-white/75">{f.text}</span>
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </div>

                    <p className="relative text-xs text-white/60">© {new Date().getFullYear()} CareLink</p>
                </aside>

                {/* Form */}
                <main className="flex items-center justify-center px-4 py-10 sm:px-8">
                    <div className="w-full max-w-sm">
                        <Logo className="mb-10 lg:hidden" />

                        <h2 className="text-2xl font-semibold tracking-tight text-ink">Welcome back</h2>
                        <p className="mt-1.5 text-sm text-ink-2">Sign in to view the CareLink dashboard.</p>

                        <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
                            {form.errors.email && (
                                <div role="alert" className="flex items-start gap-2 rounded-md bg-danger-soft px-3 py-2.5 text-sm text-danger-ink">
                                    <Icon name="alert" className="mt-0.5 size-4 shrink-0" />
                                    {form.errors.email}
                                </div>
                            )}

                            <Field label="Email address" htmlFor="email" icon="mail">
                                <input
                                    id="email"
                                    type="email"
                                    autoComplete="username"
                                    autoFocus
                                    required
                                    value={form.data.email}
                                    onChange={(e) => form.setData('email', e.target.value)}
                                    aria-invalid={Boolean(form.errors.email)}
                                    placeholder="you@example.com"
                                    className={inputClass(form.errors.email)}
                                />
                            </Field>

                            <Field label="Password" htmlFor="password" icon="lock" error={form.errors.password}>
                                <input
                                    id="password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    required
                                    value={form.data.password}
                                    onChange={(e) => form.setData('password', e.target.value)}
                                    aria-invalid={Boolean(form.errors.password)}
                                    placeholder="••••••••"
                                    className={`${inputClass(form.errors.password)} pr-11`}
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((s) => !s)}
                                    className="absolute inset-y-0 right-0 grid w-11 place-items-center text-muted hover:text-ink-2"
                                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                                >
                                    <Icon name={showPassword ? 'eyeOff' : 'eye'} className="size-[18px]" />
                                </button>
                            </Field>

                            <label className="flex items-center gap-2.5 text-sm text-ink-2 select-none">
                                <input
                                    type="checkbox"
                                    checked={form.data.remember}
                                    onChange={(e) => form.setData('remember', e.target.checked)}
                                    className="size-4 rounded border-hairline accent-[var(--accent)]"
                                />
                                Keep me signed in
                            </label>

                            <button
                                type="submit"
                                disabled={form.processing}
                                className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-accent text-sm font-semibold text-accent-ink shadow-sm transition-colors hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--accent)] disabled:opacity-70"
                            >
                                {form.processing && (
                                    <span className="size-4 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" />
                                )}
                                {form.processing ? 'Signing in…' : 'Sign in'}
                            </button>
                        </form>

                        <p className="mt-10 flex items-center gap-2 text-xs text-muted">
                            <Icon name="shield" className="size-3.5" />
                            For authorised carers only.
                        </p>
                    </div>
                </main>
            </div>
        </>
    );
}

function Field({ label, htmlFor, icon, error, children }) {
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

function inputClass(error) {
    return `h-11 w-full rounded-md border bg-surface pl-11 pr-3 text-sm text-ink placeholder:text-muted transition-shadow outline-none focus:ring-3 ${
        error
            ? 'border-[var(--status-critical)] focus:ring-[var(--danger-soft)]'
            : 'border-hairline focus:border-[var(--accent)] focus:ring-[var(--accent-soft)]'
    }`;
}
