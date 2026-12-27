/** Paper outlines, drawn to fit any box. All return a closed SVG path. */
export type Edge = 'plain' | 'wobble' | 'stamp' | 'receipt' | 'scallop';

const r1 = (n: number) => Math.round(n * 10) / 10;

export function edgePath(edge: Edge, w: number, h: number, seed = 1): string {
  if (w <= 0 || h <= 0) return '';
  switch (edge) {
    case 'plain':
      return rounded(w, h, 6);
    case 'wobble':
      return wobble(w, h, seed);
    case 'stamp':
      return bites(w, h, 4, 13, true);
    case 'scallop':
      return bites(w, h, 6, 12, false);
    case 'receipt':
      return zigzag(w, h);
  }
}

const rounded = (w: number, h: number, r: number) => `M${r} 0H${w - r}Q${w} 0 ${w} ${r}V${h - r}Q${w} ${h} ${w - r} ${h}H${r}Q0 ${h} 0 ${h - r}V${r}Q0 0 ${r} 0Z`;

/** Scissor-cut paper: straight-ish sides that never quite run true. */
function wobble(w: number, h: number, seed: number): string {
  let s = seed * 9973 + 17;
  const j = (a: number) => {
    s = (s * 16807) % 2147483647;
    return ((s / 2147483647) * 2 - 1) * a;
  };
  const a = 2.2;
  const k = 14;
  const x0 = 3;
  const y0 = 3;
  const x1 = w - 3;
  const y1 = h - 3;
  const p = (x: number, y: number) => `${r1(x)} ${r1(y)}`;
  return [
    `M${p(x0 + k, y0 + j(a))}`,
    `C${p(w * 0.35, y0 + j(a) - 1)} ${p(w * 0.65, y0 + j(a) + 1)} ${p(x1 - k, y0 + j(a))}`,
    `Q${p(x1 + j(1), y0 + j(1))} ${p(x1 + j(a), y0 + k)}`,
    `C${p(x1 + j(a), h * 0.35)} ${p(x1 + j(a), h * 0.65)} ${p(x1 + j(a), y1 - k)}`,
    `Q${p(x1 + j(1), y1 + j(1))} ${p(x1 - k, y1 + j(a))}`,
    `C${p(w * 0.65, y1 + j(a) + 1)} ${p(w * 0.35, y1 + j(a) - 1)} ${p(x0 + k, y1 + j(a))}`,
    `Q${p(x0 + j(1), y1 + j(1))} ${p(x0 + j(a), y1 - k)}`,
    `C${p(x0 + j(a), h * 0.65)} ${p(x0 + j(a), h * 0.35)} ${p(x0 + j(a), y0 + k)}`,
    `Q${p(x0 + j(1), y0 + j(1))} ${p(x0 + k, y0 + j(a))}Z`,
  ].join('');
}

/** Half circles around the edge: bitten in for a stamp, puffed out for a doily. */
function bites(w: number, h: number, r: number, gap: number, inwards: boolean): string {
  const pad = inwards ? 0 : r * 0.6;
  const run = (len: number) => {
    const n = Math.max(2, Math.round(len / gap));
    return { n, step: len / n };
  };
  const W = w - pad * 2;
  const H = h - pad * 2;
  const hx = run(W);
  const hy = run(H);
  const f = inwards ? 0 : 1;
  let d = `M${pad} ${pad}`;
  const side = (n: number, step: number, dx: number, dy: number) => {
    const flat = inwards ? (step - r * 2) / 2 : 0;
    const arc = inwards ? r * 2 : step;
    for (let i = 0; i < n; i++) {
      if (flat) d += `l${r1(dx * flat)} ${r1(dy * flat)}`;
      d += `a${r1(arc / 2)} ${r1(inwards ? r : r * 0.9)} ${dy ? 90 : 0} 0 ${f} ${r1(dx * arc)} ${r1(dy * arc)}`;
      if (flat) d += `l${r1(dx * flat)} ${r1(dy * flat)}`;
    }
  };
  side(hx.n, hx.step, 1, 0);
  side(hy.n, hy.step, 0, 1);
  side(hx.n, hx.step, -1, 0);
  side(hy.n, hy.step, 0, -1);
  return `${d}Z`;
}

function zigzag(w: number, h: number): string {
  const n = Math.max(6, Math.round(w / 11));
  const s = w / n;
  const t = 6;
  let d = `M0 ${t}`;
  for (let i = 0; i < n; i++) d += `L${r1(i * s + s / 2)} 0L${r1((i + 1) * s)} ${t}`;
  d += `V${h - t}`;
  for (let i = n; i > 0; i--) d += `L${r1(i * s - s / 2)} ${h}L${r1((i - 1) * s)} ${h - t}`;
  return `${d}Z`;
}

/** A gentle wave from 0 to w, closed downwards to `depth`. Used for dividers and for liquid. */
export function wave(w: number, amp: number, depth: number, waves = 3, phase = 0): string {
  const steps = waves * 8;
  let d = `M0 ${depth}`;
  for (let i = 0; i <= steps; i++) d += `L${r1((i / steps) * w)} ${r1(amp + Math.sin((i / steps) * waves * Math.PI * 2 + phase) * amp)}`;
  return `${d}L${w} ${depth}Z`;
}
