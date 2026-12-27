/** Accepts an address with or without https, and nothing that is not a web page. */
export function webLink(raw: string): string | null {
  // Shared text often has words around the address.
  const m = /https?:\/\/[^\s<>"']+/i.exec(raw);
  const v = m ? m[0] : /^[^\s/@]+\.[a-z]{2,}(\/\S*)?$/i.test(raw.trim()) ? `https://${raw.trim()}` : null;
  return v && /^https?:\/\/[^/\s.]+\.[^/\s]+/i.test(v) ? v.replace(/[.,;)]+$/, '') : null;
}

export const siteOf = (url: string) => (/^https?:\/\/(?:www\.)?([^/?#:]+)/i.exec(url)?.[1] ?? '').toLowerCase();

const NAMED: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '-', mdash: '-', rsquo: '’', lsquo: '‘' };
const decode = (s: string) => s.replace(/&(?:#(\d+)|#x([0-9a-f]+)|([a-z]+));/gi, (all, d?: string, x?: string, n?: string) => {
  const code = d ? Number(d) : x ? parseInt(x, 16) : 0;
  return code ? (code <= 0x10ffff ? String.fromCodePoint(code) : '') : (NAMED[(n ?? '').toLowerCase()] ?? all);
});

/** The page's own title, or nothing when it only says to log in or prove you are human. */
export function titleIn(html: string): string | null {
  const og = /<meta[^>]+property=["']og:title["'][^>]*>/i.exec(html)?.[0];
  const raw = (og && /content=(["'])([\s\S]*?)\1/i.exec(og)?.[2]) || /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html)?.[1] || '';
  const t = decode(raw).replace(/\s+/g, ' ').trim().slice(0, 120);
  return t.length < 3 || /^(log ?in|sign ?in|sign up|just a moment|attention required|access denied|error|404|403|security check|are you a robot)/i.test(t) ? null : t;
}

/** Words from the address itself, for pages that will not say what they are. */
export function titleFromAddress(url: string): string {
  const path = url.replace(/^https?:\/\/[^/]+/i, '').split(/[?#]/)[0]!;
  let last = path.split('/').filter((p) => /[a-z]{3}/i.test(p)).pop() ?? '';
  try {
    last = decodeURIComponent(last);
  } catch {
    // A stray percent sign: keep the address as it is.
  }
  const words = last.replace(/\.(html?|php|aspx?)$/i, '').replace(/[-_+]+/g, ' ').replace(/\b[0-9a-f]{8,}\b/gi, '').replace(/\s+/g, ' ').trim();
  return words.length > 4 ? (words[0]!.toUpperCase() + words.slice(1)).slice(0, 120) : siteOf(url);
}

export function kindOf(text: string): 'job' | 'internship' | 'hackathon' | 'scholarship' | 'leadership' {
  if (/hack(athon|fest)?\b|datathon|buildathon/i.test(text)) return 'hackathon';
  if (/scholar|bursar|grant|fellowship/i.test(text)) return 'scholarship';
  if (/intern(ship)?s?\b|attachment|placement/i.test(text)) return 'internship';
  if (/ambassador|leader|volunteer|mentor/i.test(text)) return 'leadership';
  return 'job';
}

/** Asks the page for its title. Nothing about the planner is sent, and no answer is not an error. */
export async function lookUpTitle(url: string): Promise<string> {
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 7000);
  try {
    const res = await fetch(url, { signal: stop.signal, credentials: 'omit', headers: { accept: 'text/html' } });
    if (res.ok && /html/i.test(res.headers.get('content-type') ?? '')) return titleIn((await res.text()).slice(0, 400_000)) ?? titleFromAddress(url);
  } catch {
    // Offline, blocked or slow.
  } finally {
    clearTimeout(t);
  }
  return titleFromAddress(url);
}
