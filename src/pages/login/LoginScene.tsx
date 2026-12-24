import { memo } from 'react';
import type { DayPart, Sky } from './loginWeather';

/**
 * ພາບພື້ນຫຼັງໜ້າເຂົ້າສູ່ລະບົບ — ທາດຫຼວງ, ພູຜາ ແລະ ແມ່ນ້ຳຂອງ. ສີທ້ອງຟ້າປ່ຽນຕາມຊ່ວງຂອງມື້ (ສີຢູ່ _login.scss: --sky-*, --hill-*),
 * ເມກ / ຝົນ ຕາມອາກາດແທ້. ແຕ້ມດ້ວຍ SVG ທັງໝົດ ບໍ່ມີໄຟລ໌ຮູບ.
 */

const W = 1600;
const H = 1000;

/** ສັນພູ: ຜາແຕ່ລະໜ່ວຍ [ກາງ x, ສູງ, ກວ້າງ, ຄວາມຊັນ 2 = ມົນ, 4 = ຜາຕັ້ງ] ຢູ່ເທິງເສັ້ນຖານ */
type Peak = [number, number, number, number?];
const ridge = (base: number, wave: number, peaks: Peak[]) => {
    const points: string[] = [];
    for (let x = 0; x <= W; x += 8) {
        const rise = peaks.reduce((max, [cx, height, width, steep = 2]) =>
            Math.max(max, height * Math.exp(-(Math.abs((x - cx) / width) ** steep))), 0);
        const rough = Math.sin(x / 37 + base) * wave + Math.sin(x / 13 + base * 2) * wave * 0.35;
        points.push(`${x} ${(base - rise - rough).toFixed(1)}`);
    }
    return `M0 ${H}L${points.join('L')}L${W} ${H}Z`;
};

const FAR = ridge(640, 5, [[90, 150, 120], [330, 235, 95, 3], [470, 170, 80, 3], [700, 120, 150], [930, 205, 110, 3], [1090, 280, 85, 3], [1240, 190, 90, 3], [1480, 240, 130]]);
const MIDDLE = ridge(700, 5, [[40, 190, 95, 3], [200, 120, 110], [560, 95, 160], [820, 70, 120], [1180, 130, 120, 3], [1350, 215, 85, 3], [1470, 165, 80, 3], [1600, 200, 90]]);
const NEAR = ridge(752, 4, [[0, 70, 200], [420, 34, 260], [1230, 44, 170], [1600, 110, 260]]);
const BANK = ridge(884, 4, [[0, 74, 330], [560, 26, 240], [1050, 30, 300], [1600, 84, 380]]);

/** ທາດຫຼວງ — ເຄິ່ງຂວາ (x ຈາກກາງ, y ຈາກພື້ນ) ແລ້ວພິກເປັນເຄິ່ງຊ້າຍ */
const THAT: [number, number][] = [
    [0, 236], [1.5, 214], [3.5, 206], [2.5, 202], [5, 194], [4, 190], [7.5, 180], [11, 164], [12, 152], [9, 142], [15, 140], [15, 134],
    [11, 132], [15, 118], [22, 104], [23, 96], [19, 88], [30, 86], [30, 79], [36, 77], [46, 62], [51, 48], [60, 46], [60, 38],
    [94, 38], [94, 22], [136, 22], [136, 8], [168, 8], [168, 0],
];
const half = `M0 0${THAT.map(([x, y]) => `L${x} ${-y}`).join('')}Z`;
const thatPath = `M${[...THAT, ...THAT.slice(1).reverse().map(([x, y]) => [-x, y] as const)].map(([x, y]) => `${x} ${-y}`).join('L')}Z`;
/** ທາດນ້ອຍອ້ອມຂ້າງ 2 ຊັ້ນ [x, y] */
const SPIRES = [66, 77, 88].map((x) => [x, -38]).concat([101, 114, 127].map((x) => [x, -22])).flatMap(([x, y]) => [[x, y], [-x, y]]);
/** ຂອບຊັ້ນ [ເຄິ່ງກວ້າງ, y] */
const TIERS = [[12, -134], [30, -82], [60, -42], [94, -34], [136, -18], [168, -5]];

/** ຕົ້ນຕານ */
const Palm = ({ x, y, size, lean = 0 }: { x: number; y: number; size: number; lean?: number }) => (
    <g transform={`translate(${x} ${y}) scale(${size})`}>
        <path d={`M-1.5 0Q${lean * 0.3} -34 ${lean} -66L${lean + 2.5} -66Q${lean * 0.3 + 3} -34 2.5 0Z`} />
        <g transform={`translate(${lean + 1} -67)`}>
            {[-200, -175, -150, -125, -100, -75, -50, -25, 0, 25].map((angle) => (
                <path key={angle} d="M0 0Q11 -8 25 1Q12 2 0 0Z" transform={`rotate(${angle})`} />
            ))}
        </g>
    </g>
);

const CLOUDS: Record<Sky, number> = { clear: 0.12, fair: 0.42, cloudy: 0.8, rain: 0.85, thunder: 0.9, fog: 0.7 };

const LoginScene = ({ part, sky }: { part: DayPart; sky: Sky }) => (
    <svg className={`bansi-login-scene is-sky-${sky}`} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMax slice" aria-hidden="true">
        <defs>
            <linearGradient id="ls-sky" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--sky-top)" />
                <stop offset="0.42" stopColor="var(--sky-mid)" />
                <stop offset="0.7" stopColor="var(--sky-low)" />
            </linearGradient>
            <linearGradient id="ls-far" x1="0" y1="0.2" x2="0" y2="0.8">
                <stop offset="0" stopColor="var(--hill-far)" />
                <stop offset="1" stopColor="var(--sky-low)" />
            </linearGradient>
            <linearGradient id="ls-middle" x1="0" y1="0.1" x2="0" y2="0.9">
                <stop offset="0" stopColor="var(--hill-middle)" />
                <stop offset="1" stopColor="var(--hill-far)" />
            </linearGradient>
            <linearGradient id="ls-river" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--sky-low)" />
                <stop offset="1" stopColor="var(--hill-near)" />
            </linearGradient>
            <radialGradient id="ls-glow">
                <stop offset="0" stopColor="var(--sun)" stopOpacity="0.75" />
                <stop offset="0.35" stopColor="var(--sun)" stopOpacity="0.24" />
                <stop offset="1" stopColor="var(--sun)" stopOpacity="0" />
            </radialGradient>
            <filter id="ls-soft" x="-30%" y="-80%" width="160%" height="260%"><feGaussianBlur stdDeviation="16" /></filter>
            <pattern id="ls-rain" width="46" height="90" patternUnits="userSpaceOnUse" patternTransform="rotate(9)">
                <path d="M8 6v20M31 48v24" stroke="#dff1f5" strokeWidth="1.4" strokeLinecap="round" />
            </pattern>
        </defs>

        <rect width={W} height={H} fill="url(#ls-sky)" />
        {part === 'night' && (
            <g fill="#fff">
                {Array.from({ length: 70 }, (_, i) => (
                    <circle key={i} cx={(i * 373 + 91) % W} cy={(i * 197 + 37) % 520} r={i % 7 === 0 ? 1.9 : 1.1} opacity={0.25 + (i % 5) * 0.14} />
                ))}
            </g>
        )}

        <g className="bansi-login-sun">
            <circle r="250" fill="url(#ls-glow)" />
            {part === 'night'
                ? <path d="M18 -42A46 46 0 1 0 42 18A37 37 0 1 1 18 -42Z" fill="var(--sun)" />
                : <circle r="46" fill="var(--sun)" />}
        </g>

        <g className="bansi-login-clouds" fill="var(--cloud)" opacity={CLOUDS[sky]} filter="url(#ls-soft)">
            <ellipse cx="260" cy="190" rx="210" ry="26" /><ellipse cx="350" cy="166" rx="110" ry="30" />
            <ellipse cx="820" cy="120" rx="240" ry="22" /><ellipse cx="760" cy="98" rx="110" ry="28" />
            <ellipse cx="1330" cy="230" rx="230" ry="26" /><ellipse cx="1260" cy="204" rx="120" ry="32" />
            <ellipse cx="620" cy="330" rx="180" ry="16" />
        </g>

        <rect className="bansi-login-gloom" width={W} height={H} />

        <path d={FAR} fill="url(#ls-far)" />
        <path d={MIDDLE} fill="url(#ls-middle)" />
        <rect y="640" width={W} height="90" fill="var(--sky-low)" opacity="0.35" filter="url(#ls-soft)" />

        <g transform="translate(866 752) scale(1.16)">
            <g fill="var(--that)">
                <path d={thatPath} />
                {SPIRES.map(([x, y]) => <path key={`${x}${y}`} d={`M${x - 4.5} ${y}h9l-1.5 -6q-2 -3 -2.2 -7L${x} ${y - 25}l-0.8 12q-0.2 4 -2.2 7Z`} />)}
            </g>
            {/* ເງົາເຄິ່ງຂວາ ແລະ ຂອບຊັ້ນ */}
            <path d={half} fill="var(--that-shade)" opacity="0.38" />
            <g stroke="var(--that-shade)" strokeWidth="1.6" opacity="0.55">
                {TIERS.map(([x, y]) => <path key={y} d={`M${-x} ${y}H${x}`} />)}
            </g>
        </g>
        <path d={NEAR} fill="var(--hill-near)" />
        <g fill="var(--hill-near)">
            <Palm x={612} y={738} size={1.35} lean={6} /><Palm x={650} y={738} size={1} lean={-5} />
            <Palm x={478} y={728} size={1.1} lean={-6} /><Palm x={1100} y={728} size={1.2} lean={6} />
        </g>

        <path d={`M0 790Q400 776 800 784T${W} 780V${H}H0Z`} fill="url(#ls-river)" />
        <g className="bansi-login-shine" fill="var(--sun)">
            {[0, 1, 2, 3, 4, 5].map((i) => (
                <rect key={i} x={-70 + (i % 3) * 14 + i * 4} y={802 + i * 13} width={140 - i * 16} height="2.5" rx="1.25" opacity={0.6 - i * 0.08} />
            ))}
        </g>
        {/* ເຮືອຫາງຍາວ */}
        <path transform="translate(330 14)" d="M560 826q52 13 118 -3l9 -7 -5 11q-58 17 -112 7ZM612 829l3 -17 4 0 2 17Z" fill="var(--bank)" />

        <path d={BANK} fill="var(--bank)" />
        {(sky === 'rain' || sky === 'thunder') && <rect className="bansi-login-rain" y="-100" width={W} height={H + 100} fill="url(#ls-rain)" />}
    </svg>
);

export default memo(LoginScene);
