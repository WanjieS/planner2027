// Draws the four interface sounds from sine waves and noise, so there is nothing to license.
import { writeFileSync } from 'node:fs';
const RATE = 44100;
function wav(name, seconds, f) {
  const n = Math.floor(RATE * seconds);
  const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(RATE, 24); b.writeUInt32LE(RATE * 2, 28);
  b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const t = i / RATE;
    const fade = Math.min(1, (seconds - t) / 0.02);
    b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, f(t) * fade)) * 32000), 44 + i * 2);
  }
  writeFileSync(new URL(`../assets/sounds/${name}.wav`, import.meta.url), b);
}
const TAU = Math.PI * 2;
// A kalimba-like tine: a pure tone with a quiet high overtone that dies away first.
const tine = (t, hz, at = 0, amp = 0.4) => (t < at ? 0 : ((x) => amp * Math.min(1, x / 0.003) * (Math.exp(-7 * x) * Math.sin(TAU * hz * x) + 0.3 * Math.exp(-26 * x) * Math.sin(TAU * hz * 5.4 * x)))(t - at));
let seed = 7;
const noise = () => ((seed = (seed * 16807) % 2147483647) / 2147483647) * 2 - 1;
let low = 0;
const soft = (k) => (low += k * (noise() - low));
wav('tap', 0.18, (t) => tine(t, 880, 0, 0.35));
wav('done', 0.75, (t) => tine(t, 659.25) + tine(t, 783.99, 0.08) + tine(t, 1046.5, 0.16));
low = 0;
wav('slap', 0.9, (t) => 0.9 * Math.exp(-38 * t) * Math.sin(TAU * (150 - 260 * Math.min(t, 0.25)) * t) + 0.5 * Math.exp(-55 * t) * soft(0.5) + tine(t, 1046.5, 0.12, 0.25) + tine(t, 1318.5, 0.2, 0.25) + tine(t, 1568, 0.28, 0.25));
low = 0;
wav('page', 0.34, (t) => 1.5 * Math.sin((Math.PI * t) / 0.34) ** 2 * soft(0.12 + 0.5 * t));
