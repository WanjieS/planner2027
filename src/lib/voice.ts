/** Squeezes any number of loudness samples into a fixed number of bars from 0 to 1. */
export function toWave(samples: number[], bars = 48): number[] {
  if (!samples.length) return Array(bars).fill(0.08);
  return Array.from({ length: bars }, (_, i) => {
    const a = Math.floor((i * samples.length) / bars);
    const b = Math.max(a + 1, Math.floor(((i + 1) * samples.length) / bars));
    const peak = Math.max(...samples.slice(a, b));
    return Math.round(Math.max(0.08, Math.min(1, peak)) * 100) / 100;
  });
}

const TOPICS: [string, RegExp][] = [
  ['AI/ML', /\b(ai|machine learning|neural|model|training|regression|classif|dataset|gradient|llm|deep learning)\w*/gi],
  ['Fintech', /\b(fintech|bank|payment|m-?pesa|credit|loan|ledger|interest rate|currency|invest)\w*/gi],
  ['Cybersec', /\b(security|encrypt|phishing|malware|firewall|vulnerab|attack|password|hash)\w*/gi],
  ['Agri-tech', /\b(farm|crop|soil|agri|irrigation|livestock|harvest)\w*/gi],
  ['Maths', /\b(integral|derivative|matrix|theorem|proof|probabilit|statistic|calculus)\w*/gi],
];
export const TOPIC_NAMES = [...TOPICS.map((t) => t[0]), 'General'];

/** Best guess at the subject from the words in a transcript. */
export function guessTopic(text: string): string {
  let best = 'General';
  let top = 0;
  for (const [name, rx] of TOPICS) {
    const n = text.match(rx)?.length ?? 0;
    if (n > top) [best, top] = [name, n];
  }
  return best;
}

export const mmss = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
