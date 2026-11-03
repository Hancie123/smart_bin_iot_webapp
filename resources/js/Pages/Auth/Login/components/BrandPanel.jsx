import Logo from '../../../../Components/Logo';
import CollectionScene from './CollectionScene';

/**
 * The branded half of the sign-in screen, shown on large screens only.
 */
export default function BrandPanel() {
    return (
        <aside className="relative hidden overflow-hidden bg-gradient-to-br from-[#000000] via-[#141414] to-[#262626] p-12 text-white lg:flex lg:flex-col xl:p-16">
            <div
                className="pointer-events-none absolute inset-0 opacity-[0.07]"
                style={{ backgroundImage: 'radial-gradient(currentColor 1px, transparent 1px)', backgroundSize: '22px 22px' }}
            />

            <Logo inverted />

            <div className="relative mt-auto mb-auto w-full max-w-2xl pt-16">
                <h1 className="text-4xl leading-tight font-semibold tracking-tight xl:text-5xl">Smarter bins. Cleaner spaces.</h1>
                <p className="mt-4 max-w-xl text-base leading-relaxed text-white/75 xl:text-lg">
                    Smart Bin monitors every bin in real time, so you empty the right ones at the right time and never
                    miss an overflow.
                </p>

                <CollectionScene className="mt-14 w-full text-white" />
            </div>

            <p className="relative text-xs text-white/50">© {new Date().getFullYear()} Smart Bin</p>
        </aside>
    );
}
