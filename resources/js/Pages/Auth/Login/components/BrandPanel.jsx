import Icon from '../../../../Components/Icon';
import Logo from '../../../../Components/Logo';

const FEATURES = [
    { icon: 'activity', title: 'Room-by-room activity', text: 'Motion patterns from every room, hour by hour.' },
    { icon: 'thermometer', title: 'Comfort monitoring', text: 'Temperature and humidity with cold-room warnings.' },
    { icon: 'shield', title: 'Private by design', text: 'Ambient sensors only. No cameras, no microphones.' },
];

/**
 * The branded half of the sign-in screen, shown on large screens only.
 */
export default function BrandPanel() {
    return (
        <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#000000] via-[#141414] to-[#262626] p-12 text-white lg:flex lg:flex-col">
            <svg className="pointer-events-none absolute inset-x-0 bottom-0 h-64 w-full opacity-15" viewBox="0 0 800 200" preserveAspectRatio="none" aria-hidden="true">
                <path d="M0 120h220l30-60 45 120 40-150 35 90h430" fill="none" stroke="currentColor" strokeWidth="3" strokeLinejoin="round" />
            </svg>
            <div className="pointer-events-none absolute -top-24 -right-24 size-96 rounded-full bg-white/5" />

            <Logo inverted />

            <div className="relative mt-auto mb-auto max-w-md pt-16">
                <h1 className="text-4xl leading-tight font-semibold tracking-tight">Peace of mind for independent living.</h1>
                <p className="mt-4 text-base leading-relaxed text-white/80">
                    Smart Bin turns ambient home sensors into a clear picture of daily routines, so carers can notice
                    changes early.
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

            <p className="relative text-xs text-white/60">© {new Date().getFullYear()} Smart Bin</p>
        </aside>
    );
}
