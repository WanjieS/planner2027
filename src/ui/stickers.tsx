import { memo } from 'react';
import Svg, { G, Path } from 'react-native-svg';
import { C } from './theme';

/**
 * The sticker sheet. Each sticker is a list of shapes on a 100 by 100 board. The component draws
 * them three times: a soft paper shadow, the white die-cut border, then the ink and colour.
 */
type Shape = { d: string; f?: string; w?: number; s?: string; inside?: true };

const c = (x: number, y: number, r: number, ry = r) => `M${x - r} ${y}a${r} ${ry} 0 1 0 ${r * 2} 0a${r} ${ry} 0 1 0 ${-r * 2} 0Z`;
const petal = (cx: number, cy: number, deg: number, len: number, wide: number) => {
  const a = (deg * Math.PI) / 180;
  const p = (x: number, y: number) => `${(cx + x * Math.cos(a) - y * Math.sin(a)).toFixed(1)} ${(cy + x * Math.sin(a) + y * Math.cos(a)).toFixed(1)}`;
  return `M${p(6, 0)}C${p(len * 0.4, -wide)} ${p(len, -wide)} ${p(len, 0)}C${p(len, wide)} ${p(len * 0.4, wide)} ${p(6, 0)}Z`;
};
const star = (cx: number, cy: number, R: number, r: number, turn = -90, points = 5) =>
  `${Array.from({ length: points * 2 }, (_, i) => {
    const a = ((turn + (i * 180) / points) * Math.PI) / 180;
    const q = i % 2 ? r : R;
    return `${i ? 'L' : 'M'}${(cx + q * Math.cos(a)).toFixed(1)} ${(cy + q * Math.sin(a)).toFixed(1)}`;
  }).join('')}Z`;
const HEART = (x: number, y: number, s: number) => `M${x} ${y + 9 * s}C${x - 14 * s} ${y} ${x - 10 * s} ${y - 10 * s} ${x - 4.5 * s} ${y - 9 * s}C${x - 2 * s} ${y - 8.6 * s} ${x} ${y - 6 * s} ${x} ${y - 4.5 * s}C${x} ${y - 6 * s} ${x + 2 * s} ${y - 8.6 * s} ${x + 4.5 * s} ${y - 9 * s}C${x + 10 * s} ${y - 10 * s} ${x + 14 * s} ${y} ${x} ${y + 9 * s}Z`;
const line = (d: string, w = 3, s: string = C.ink): Shape => ({ d, w, s, inside: true });
const eyes = (x: number, y: number, gap: number): Shape[] => [
  { d: c(x - gap, y, 2.6), f: C.ink, w: 0, inside: true },
  { d: c(x + gap, y, 2.6), f: C.ink, w: 0, inside: true },
];
const cheeks = (x: number, y: number, gap: number): Shape => ({ d: c(x - gap, y, 4, 2.6) + c(x + gap, y, 4, 2.6), f: C.candy, w: 0, inside: true });
const shine = (d: string): Shape => ({ d, w: 4, s: '#FFFFFFCC', inside: true });

const BEAR = '#A8705A';
const SKY = '#B9C6F2';

const SHEET = {
  daisy: [
    ...[0, 45, 90, 135, 180, 225, 270, 315].map((a) => ({ d: petal(50, 50, a + 10, 38, 13), f: '#FFFFFF' })),
    { d: c(50, 50, 14), f: C.butter },
    ...eyes(50, 48, 5),
    line('M46 54Q50 58 54 54', 2.6),
  ],
  purse: [
    { d: 'M24 44Q14 84 32 86H68Q86 84 76 44Z', f: C.candy },
    { d: 'M20 46Q20 30 50 30Q80 30 80 46Q50 54 20 46Z', f: C.rouge },
    { d: c(44, 22, 7), f: C.butter },
    { d: c(57, 23, 7), f: C.butter },
    ...eyes(50, 64, 9),
    cheeks(50, 70, 17),
    line('M46 68Q50 73 54 68', 2.6),
    shine('M28 58Q26 66 28 74'),
  ],
  rocket: [
    { d: 'M34 56L18 72L36 74Z', f: C.rouge },
    { d: 'M66 56L82 72L64 74Z', f: C.rouge },
    { d: 'M42 78Q50 98 58 78Z', f: C.butter },
    { d: 'M50 8Q74 32 64 78H36Q26 32 50 8Z', f: C.blush },
    { d: 'M50 8Q61 19 65 32H35Q39 19 50 8Z', f: C.candy },
    { d: c(50, 48, 10), f: SKY },
    shine('M45 45Q47 42 50 42'),
  ],
  case: [
    { d: 'M38 34V24Q38 18 44 18H56Q62 18 62 24V34H54V26H46V34Z', f: C.burgundy },
    { d: 'M16 34H84Q88 34 88 40V78Q88 84 82 84H18Q12 84 12 78V40Q12 34 16 34Z', f: '#C98A6B' },
    line('M12 56Q50 66 88 56'),
    { d: 'M50 60Q34 46 32 58Q32 70 50 62Q68 70 68 58Q66 46 50 60Z', f: C.rouge },
    { d: c(50, 60, 5), f: C.candy },
    shine('M20 42H32'),
  ],
  cap: [
    { d: 'M28 48V70Q50 84 72 70V48Z', f: C.rouge },
    { d: 'M50 22L94 44L50 66L6 44Z', f: C.burgundy },
    { d: 'M80 50V72', w: 3.6, s: C.butter },
    { d: c(80, 77, 6, 8), f: C.butter },
    line('M50 44L80 51', 3, C.butter),
    shine('M24 42L46 31'),
  ],
  letter: [
    { d: 'M12 28H88V80H12Z', f: C.pastel },
    { d: 'M12 28L50 60L88 28Z', f: C.candy },
    { d: 'M12 80L40 52M88 80L60 52', w: 2.6 },
    { d: HEART(50, 58, 1.35), f: '#D9304F' },
    shine('M43 53Q44 50 47 50'),
  ],
  sprout: [
    { d: 'M50 52Q50 32 47 26', w: 4, s: '#5E7F45' },
    { d: 'M47 30Q24 34 20 12Q44 8 47 30Z', f: C.sage },
    { d: 'M49 38Q70 38 78 18Q54 14 49 38Z', f: '#A9C48D' },
    { d: 'M20 50H76L70 82Q69 88 62 88H34Q27 88 26 82Z', f: C.cream },
    { d: 'M75 56Q92 54 88 68Q85 76 72 74', w: 4 },
    ...eyes(48, 66, 8),
    cheeks(48, 72, 16),
    line('M44 70Q48 75 52 70', 2.6),
  ],
  button: [
    { d: c(50, 50, 38), f: '#D9304F' },
    { d: c(50, 50, 27), w: 2.6, inside: true },
    ...[[42, 42], [58, 42], [42, 58], [58, 58]].map(([x, y]) => ({ d: c(x!, y!, 4.4), f: C.ink, w: 0, inside: true as const })),
    line('M42 42L58 58M58 42L42 58', 2.4, C.blush),
    shine('M20 42Q24 26 38 19'),
  ],
  bear: [
    { d: c(24, 28, 13), f: BEAR },
    { d: c(76, 28, 13), f: BEAR },
    { d: c(24, 29, 6) + c(76, 29, 6), f: C.pastel, w: 0, inside: true },
    { d: c(50, 54, 37, 34), f: BEAR },
    { d: c(50, 66, 16, 12), f: '#F3D9C4', w: 0, inside: true },
    ...eyes(50, 50, 14),
    cheeks(50, 60, 25),
    { d: 'M44 60H56Q55 67 50 67Q45 67 44 60Z', f: C.ink, w: 0, inside: true },
    line('M50 66V70M44 72Q50 76 56 72', 2.6),
  ],
  heart: [{ d: HEART(50, 52, 3.9), f: '#D9304F' }, shine('M24 38Q26 27 36 25')],
  star: [{ d: star(50, 53, 42, 21), f: C.butter }, ...eyes(50, 50, 7), cheeks(50, 56, 14), line('M46 56Q50 60 54 56', 2.6)],
  flame: [
    { d: 'M52 8Q60 28 74 40Q88 56 78 74Q68 92 50 92Q30 92 22 74Q16 56 30 42Q34 52 40 52Q36 28 52 8Z', f: C.rouge },
    { d: 'M50 50Q66 62 62 76Q58 86 50 86Q40 86 38 76Q36 64 50 50Z', f: C.butter },
    ...eyes(50, 72, 5),
    line('M47 77Q50 80 53 77', 2.4),
  ],
  bow: [
    { d: 'M44 50L28 88L42 82L50 56L58 82L72 88L56 50Z', f: C.candy },
    { d: 'M50 44Q16 10 10 34Q8 62 50 46Q92 62 90 34Q84 10 50 44Z', f: C.rouge },
    { d: c(50, 45, 9), f: C.candy },
    line('M22 32Q32 34 42 42M78 32Q68 34 58 42', 2.4),
  ],
  tape: [
    { d: 'M10 24H90Q94 24 94 30V72Q94 78 88 78H12Q6 78 6 72V30Q6 24 10 24Z', f: C.candy },
    { d: 'M16 32H84V58H16Z', f: C.cream },
    { d: c(34, 46, 8) + c(66, 46, 8), f: C.burgundy, inside: true },
    { d: c(34, 46, 2.6) + c(66, 46, 2.6), f: C.cream, w: 0, inside: true },
    { d: 'M28 78L33 66H67L72 78Z', f: C.rouge },
  ],
  basket: [
    { d: 'M24 46Q26 14 50 14Q74 14 76 46', w: 5, s: '#A8705A' },
    { d: 'M14 46H86L78 84Q77 88 72 88H28Q23 88 22 84Z', f: '#DBA77F' },
    line('M20 60H80M23 74H77M38 47L40 87M62 47L60 87', 2.4, '#A8705A'),
    { d: 'M14 46H86Q82 60 74 52Q68 62 60 52Q52 62 44 52Q36 62 28 52Q20 60 14 46Z', f: C.blush },
  ],
  bean: [
    { d: 'M26 14H74Q90 14 90 30Q90 46 74 46H26Q10 46 10 30Q10 14 26 14Z', f: C.butter },
    { d: 'M50 14H74Q90 14 90 30Q90 46 74 46H50Z', f: C.candy },
    { d: 'M26 56H74Q90 56 90 72Q90 88 74 88H26Q10 88 10 72Q10 56 26 56Z', f: C.sage },
    { d: 'M50 56H74Q90 56 90 72Q90 88 74 88H50Z', f: C.cream },
    shine('M22 24H40M22 66H40'),
  ],
  plate: [
    { d: c(50, 52, 40, 36), f: C.cream },
    { d: c(50, 52, 27, 23), f: C.blush, w: 2.4, inside: true },
    { d: 'M34 54Q36 40 50 42Q66 40 66 54Q60 64 50 63Q38 64 34 54Z', f: C.butter, inside: true },
    { d: HEART(52, 52, 0.7), f: '#D9304F', w: 0, inside: true },
  ],
  candy: [
    { d: 'M30 50L8 34L12 52L6 68Z', f: C.rouge },
    { d: 'M70 50L92 34L88 52L94 68Z', f: C.rouge },
    { d: c(50, 51, 25), f: C.pastel },
    line('M42 28Q54 50 40 73M58 28Q70 50 57 74', 4, C.rouge),
    ...eyes(50, 49, 8),
    line('M46 56Q50 60 54 56', 2.6),
  ],
  shoe: [
    { d: 'M12 44Q26 50 36 30L62 52Q88 56 90 72H12Z', f: SKY },
    { d: 'M10 70H92Q92 84 82 84H18Q10 84 10 70Z', f: C.cream },
    line('M44 38L36 46M52 45L44 53M60 51L52 59', 3),
  ],
  lock: [
    { d: 'M32 46V32Q32 12 50 12Q68 12 68 32V46H58V33Q58 22 50 22Q42 22 42 33V46Z', f: C.butter },
    { d: HEART(50, 62, 3.2), f: C.candy },
    { d: 'M50 54Q57 54 56 61Q55 64 53 65L55 75H45L47 65Q45 64 44 61Q43 54 50 54Z', f: C.burgundy, w: 0, inside: true },
  ],
  flower: [
    ...[0, 72, 144, 216, 288].map((a) => ({ d: petal(50, 50, a - 90, 42, 21), f: C.candy })),
    { d: c(50, 50, 13), f: C.butter },
  ],
} satisfies Record<string, Shape[]>;

export type StickerName = keyof typeof SHEET;

export const Sticker = memo(function Sticker({ name, size = 48, tilt = 0, die = true }: { name: StickerName; size?: number; tilt?: number; die?: boolean }) {
  const shapes: Shape[] = SHEET[name];
  const outer = shapes.filter((s) => !s.inside);
  return (
    <Svg width={size} height={size} viewBox="-8 -8 116 118" style={tilt ? { transform: [{ rotate: `${tilt}deg` }] } : undefined} pointerEvents="none">
      {die && (
        <>
          <G transform="translate(1.5 5)">
            {outer.map((s, i) => <Path key={i} d={s.d} fill={C.burgundy} fillOpacity={0.22} stroke={C.burgundy} strokeOpacity={0.22} strokeWidth={11} strokeLinejoin="round" strokeLinecap="round" />)}
          </G>
          {outer.map((s, i) => <Path key={i} d={s.d} fill="#fff" stroke="#fff" strokeWidth={13} strokeLinejoin="round" strokeLinecap="round" />)}
        </>
      )}
      {shapes.map((s, i) => (
        <Path key={i} d={s.d} fill={s.f ?? 'none'} stroke={s.w === 0 ? 'none' : (s.s ?? C.ink)} strokeWidth={s.w ?? 3} strokeLinejoin="round" strokeLinecap="round" />
      ))}
    </Svg>
  );
});
