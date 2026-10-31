import { useEffect, useState } from 'react';

/** One loop of the fill → alert → collect cycle. */
const DURATION = '10s';

const BIN_HEIGHT = 84;
const BIN_BOTTOM = 164;

/** The truck crosses the scene between these points of the loop. */
const TRUCK_FROM = 0.5;
const TRUCK_TO = 0.95;
const TRUCK_START_X = -130;
const TRUCK_END_X = 540;
const TRUCK_MIDDLE = 55;

/**
 * Each bin: its centre, the level it starts the loop at, and when (0-1) it becomes full.
 *
 * @type {Array<{cx: number, start: number, fullAt: number}>}
 */
const BINS = [
    { cx: 90, start: 0.3, fullAt: 0.28 },
    { cx: 200, start: 0.1, fullAt: 0.42 },
    { cx: 310, start: 0.45, fullAt: 0.33 },
    { cx: 420, start: 0.2, fullAt: 0.46 },
];

/**
 * Captions with the loop's key times and opacities, so the active step lights up.
 *
 * @type {Array<{label: string, x: number, keyTimes: string, values: string}>}
 */
const STEPS = [
    { label: '1 · Bins fill up', x: 90, keyTimes: '0;0.29;0.31;0.94;0.96;1', values: '1;1;0.4;0.4;1;1' },
    { label: '2 · Sensors alert', x: 255, keyTimes: '0;0.29;0.31;0.49;0.51;1', values: '0.4;0.4;1;1;0.4;0.4' },
    { label: '3 · Truck collects', x: 420, keyTimes: '0;0.49;0.51;0.94;0.96;1', values: '0.4;0.4;1;1;0.4;0.4' },
];

/**
 * The moment the passing truck reaches a bin and empties it.
 */
function emptiedAt(cx) {
    return TRUCK_FROM + ((cx - TRUCK_MIDDLE - TRUCK_START_X) / (TRUCK_END_X - TRUCK_START_X)) * (TRUCK_TO - TRUCK_FROM);
}

function usePrefersReducedMotion() {
    const [reduced, setReduced] = useState(
        () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches,
    );

    useEffect(() => {
        const query = window.matchMedia('(prefers-reduced-motion: reduce)');
        const update = () => setReduced(query.matches);
        query.addEventListener('change', update);

        return () => query.removeEventListener('change', update);
    }, []);

    return reduced;
}

function Bin({ cx, start, fullAt, animate }) {
    const emptyAt = emptiedAt(cx);
    const keyTimes = `0;${fullAt};${emptyAt};${emptyAt + 0.04};1`;
    const heights = [start, 1, 1, 0, start].map((level) => level * BIN_HEIGHT);
    const signalTimes = `0;${fullAt};${fullAt + 0.01};${emptyAt};${emptyAt + 0.01};1`;

    return (
        <g>
            <path d={`M${cx - 10} 52h20M${cx - 34} 60h68`} />
            <rect x={cx - 30} y={70} width={60} height={100} rx="6" />
            <rect
                x={cx - 22}
                y={BIN_BOTTOM - heights[0]}
                width={44}
                height={heights[0]}
                rx="3"
                fill="currentColor"
                fillOpacity="0.85"
                stroke="none"
            >
                {animate && (
                    <>
                        <animate attributeName="height" dur={DURATION} repeatCount="indefinite" keyTimes={keyTimes} values={heights.join(';')} />
                        <animate attributeName="y" dur={DURATION} repeatCount="indefinite" keyTimes={keyTimes} values={heights.map((h) => BIN_BOTTOM - h).join(';')} />
                    </>
                )}
            </rect>

            {animate && (
                <g opacity="0">
                    <animate attributeName="opacity" dur={DURATION} repeatCount="indefinite" keyTimes={signalTimes} values="0;0;1;1;0;0" />
                    <circle cx={cx} cy={38} r="3.5" fill="currentColor" stroke="none" />
                    <circle cx={cx} cy={38} r="4" strokeWidth="2">
                        <animate attributeName="r" dur="1.2s" repeatCount="indefinite" values="4;16" />
                        <animate attributeName="opacity" dur="1.2s" repeatCount="indefinite" values="0.9;0" />
                    </circle>
                </g>
            )}
        </g>
    );
}

function Wheel({ cx, animate }) {
    return (
        <g>
            <circle cx={cx} cy={198} r="9" fill="#141414" />
            <path d={`M${cx - 9} 198h18`} strokeWidth="2">
                {animate && (
                    <animateTransform attributeName="transform" type="rotate" dur="0.8s" repeatCount="indefinite" values={`0 ${cx} 198;360 ${cx} 198`} />
                )}
            </path>
        </g>
    );
}

function Truck({ animate }) {
    return (
        <g transform={`translate(${TRUCK_START_X} 0)`}>
            <animateTransform
                attributeName="transform"
                type="translate"
                dur={DURATION}
                repeatCount="indefinite"
                keyTimes={`0;${TRUCK_FROM};${TRUCK_TO};1`}
                values={`${TRUCK_START_X} 0;${TRUCK_START_X} 0;${TRUCK_END_X} 0;${TRUCK_END_X} 0`}
            />
            <rect x={0} y={146} width={76} height={48} rx="4" fill="#141414" />
            <path d="M10 160h56M10 172h56" strokeWidth="2" opacity="0.6" />
            <path d="M76 158h20l14 18v18H76z" fill="#141414" />
            <path d="M82 164h11l8 11H82z" strokeWidth="2" />
            <Wheel cx={22} animate={animate} />
            <Wheel cx={90} animate={animate} />
        </g>
    );
}

/**
 * The smart bin process as a looping illustration: bins fill, their sensors ping when full,
 * and a truck passes to empty them. Shows a still frame when the visitor prefers reduced motion.
 */
export default function CollectionScene({ className = '' }) {
    const animate = !usePrefersReducedMotion();

    return (
        <svg
            className={className}
            viewBox="0 0 520 250"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
            role="img"
            aria-label="Bins fill up, their sensors send an alert, and a collection truck empties them."
        >
            <path d="M0 208h520" strokeWidth="2" strokeDasharray="10 10" opacity="0.4" />

            {BINS.map((bin) => (
                <Bin key={bin.cx} {...bin} animate={animate} />
            ))}

            {animate && <Truck animate={animate} />}

            {STEPS.map((step) => (
                <text
                    key={step.label}
                    x={step.x}
                    y={240}
                    textAnchor="middle"
                    fill="currentColor"
                    stroke="none"
                    fontSize="14"
                    fontWeight="600"
                    opacity={animate ? 0.4 : 1}
                >
                    {animate && <animate attributeName="opacity" dur={DURATION} repeatCount="indefinite" keyTimes={step.keyTimes} values={step.values} />}
                    {step.label}
                </text>
            ))}
        </svg>
    );
}
