import { Head, useForm } from '@inertiajs/react';
import { useState } from 'react';
import Icon from '../../../Components/Icon';
import Logo from '../../../Components/Logo';
import BrandPanel from './components/BrandPanel';
import Field, { inputClass } from './components/Field';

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
                <BrandPanel />

                <main className="flex items-center justify-center px-4 py-10 sm:px-8">
                    <div className="w-full max-w-sm">
                        <Logo className="mb-10 lg:hidden" />

                        <h2 className="text-2xl font-semibold tracking-tight text-ink">Welcome back</h2>
                        <p className="mt-1.5 text-sm text-ink-2">Sign in to view the Smart Bin dashboard.</p>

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
