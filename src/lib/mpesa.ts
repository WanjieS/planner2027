import type { Category, PartyRule, Scope } from '../data/types';

/**
 * Turns M-Pesa confirmation messages into ledger entries. Everything runs on the phone.
 * Wording varies between message types, so each kind has its own pattern and anything
 * unrecognised is reported as skipped, never guessed.
 */
export type MpesaKind = 'received' | 'sent' | 'paybill' | 'till' | 'withdraw' | 'deposit' | 'airtime' | 'to-savings' | 'from-savings' | 'reversal';

export type ParsedMpesa = {
  code?: string;
  kind: MpesaKind;
  direction: 'in' | 'out';
  amount: number;
  fee: number;
  party: string;
  balance?: number;
  at: number;
};

const MONEY = String.raw`(?:Ksh|KES|Kshs)\.?\s*([\d,]+(?:\.\d{1,2})?)`;
const DATE = String.raw`(?:on\s*)?(\d{1,2})\/(\d{1,2})\/(\d{2,4})\s*(?:at)?\s*(\d{1,2}):(\d{2})\s*([AP]M)?`;

const money = (s: string | undefined) => (s ? Number(s.replace(/,/g, '')) : 0);
const re = (s: string) => new RegExp(s, 'i');

const PATTERNS: { kind: MpesaKind; direction: 'in' | 'out'; rx: RegExp; party: (m: RegExpMatchArray) => string }[] = [
  { kind: 'to-savings', direction: 'out', rx: re(`${MONEY}\\s+(?:transferred|sent|moved)\\s+to\\s+(M-?Shwari|KCB M-?PESA|Ziidi|Lock Savings|Mali)`), party: (m) => m[2]! },
  { kind: 'from-savings', direction: 'in', rx: re(`${MONEY}\\s+(?:transferred|sent|moved|withdrawn)\\s+from\\s+(?:your\\s+)?(M-?Shwari|KCB M-?PESA|Ziidi|Lock Savings|Mali)`), party: (m) => m[2]! },
  { kind: 'reversal', direction: 'in', rx: re(`(?:reversed|reversal)[\\s\\S]*?${MONEY}\\s+(?:is|has been)\\s+credited`), party: () => 'Reversal' },
  { kind: 'received', direction: 'in', rx: re(`received\\s+${MONEY}\\s+from\\s+(.+?)(?=\\s+on\\s+\\d|\\s+New\\s|\\.\\s|\\.?$)`), party: (m) => m[2]! },
  { kind: 'paybill', direction: 'out', rx: re(`${MONEY}\\s+sent\\s+to\\s+(.+?)\\s+for\\s+account`), party: (m) => m[2]! },
  { kind: 'till', direction: 'out', rx: re(`${MONEY}\\s+paid\\s+to\\s+(.+?)(?=\\.?\\s+on\\s+\\d|\\.\\s|\\.?$)`), party: (m) => m[2]! },
  { kind: 'withdraw', direction: 'out', rx: re(`withdraw\\s+${MONEY}\\s+from\\s+(.+?)(?=\\s+New\\s|\\.\\s|\\.?$)`), party: (m) => m[2]!.replace(/^\d+\s*-\s*/, '') },
  { kind: 'deposit', direction: 'in', rx: re(`give\\s+${MONEY}\\s+cash\\s+to\\s+(.+?)(?=\\s+New\\s|\\.\\s|\\.?$)`), party: (m) => m[2]! },
  { kind: 'airtime', direction: 'out', rx: re(`bought\\s+${MONEY}\\s+of\\s+airtime`), party: () => 'Safaricom airtime' },
  { kind: 'sent', direction: 'out', rx: re(`(?:sent\\s+)?${MONEY}\\s+(?:sent\\s+)?to\\s+(.+?)(?=\\s+on\\s+\\d|\\.\\s|\\.?$)`), party: (m) => m[2]! },
];

/** Drops phone numbers and shouting capitals: "JANE WANJIRU 0712345678" becomes "Jane Wanjiru". */
export function cleanParty(raw: string): string {
  const s = raw.replace(/(?:\+?254|0)\d{2}[\d*]{4,}\d*/g, '').replace(/\s+/g, ' ').replace(/[.\s-]+$/, '').trim();
  if (!s) return 'Unknown';
  return s === s.toUpperCase() ? s.toLowerCase().replace(/(^|[\s'-])\p{L}/gu, (c) => c.toUpperCase()) : s;
}

export function parseMpesa(text: string, fallbackAt = Date.now()): ParsedMpesa | null {
  const t = text.replace(/\s+/g, ' ').trim();
  const code = t.match(/^\W*([A-Z0-9]{10})\s+confirmed/i)?.[1]?.toUpperCase();
  // Failed payments and marketing never carry a confirmation, so nothing moves without one.
  if (!code && !/m-?pesa\s+confirm/i.test(t)) return null;
  if (/^\W*(?:[A-Z0-9]{10}\s+)?failed/i.test(t)) return null;

  for (const p of PATTERNS) {
    const m = t.match(p.rx);
    if (!m) continue;
    const amount = money(m[1]);
    if (!(amount > 0) || !Number.isFinite(amount)) return null;
    const d = t.match(re(DATE));
    let at = fallbackAt;
    if (d) {
      const [, dd, mo, yy, hh, mi, ap] = d;
      const year = yy!.length === 2 ? 2000 + +yy! : +yy!;
      const hour = ap ? (+hh! % 12) + (ap.toUpperCase() === 'PM' ? 12 : 0) : +hh!;
      const parsed = new Date(year, +mo! - 1, +dd!, hour, +mi!);
      if (parsed.getMonth() === +mo! - 1 && parsed.getDate() === +dd!) at = +parsed;
    }
    const balance = t.match(re(`M-?PESA\\s+balance\\s+is\\s+${MONEY}`));
    const fee = t.match(re(`transaction\\s+cost,?\\s*${MONEY}`));
    return {
      code,
      kind: p.kind,
      direction: p.direction,
      amount,
      fee: money(fee?.[1]),
      party: cleanParty(p.party(m)),
      balance: balance ? money(balance[1]) : undefined,
      at,
    };
  }
  return null;
}

/** Splits one paste holding many messages. A confirmation code starts each new message. */
export function splitMessages(paste: string): string[] {
  return paste
    .split(/(?=\b(?=[A-Z0-9]*\d)(?=[A-Z0-9]*[A-Z])[A-Z0-9]{10}\s+Confirmed)|\n\s*\n/i)
    .map((s) => s.trim())
    .filter(Boolean);
}

const KEYWORDS: [RegExp, Category, boolean][] = [
  [/naivas|quickmart|carrefour|chandarana|cleanshelf|supermarket|grocer|butcher|mama mboga|eastmatt/i, 'food', true],
  [/kfc|java|artcaffe|pizza|chicken inn|glovo|uber eats|bolt food|cafe|restaurant|galitos|cj'?s/i, 'fun', false],
  [/uber|bolt|little cab|sacco|matatu|shell|total|rubis|ola energy|petrol|sgr|railway/i, 'transport', true],
  [/kplc|water|zuku|faiba|safaricom home|dstv|gotv|token/i, 'bills', true],
  [/rent|landlord|properties|apartments|hostel/i, 'rent', true],
  [/university|college|school|helb|ecitizen|bookshop|text book centre|coursera|udemy/i, 'school', true],
  [/pharmacy|chemist|hospital|clinic|goodlife|nhif|\bsha\b|medical/i, 'health', true],
  [/netflix|spotify|showmax|cinema|imax|ticketsasa|mookh|bar\b|lounge|betika|sportpesa/i, 'fun', false],
  [/jumia|kilimall|fashion|boutique|shein|cosmetics|beauty|miniso/i, 'shopping', false],
  [/airtime|bundles/i, 'airtime', true],
];

export type Tag = { category: Category; scope: Scope; essential: boolean };

export function tagFor(p: Pick<ParsedMpesa, 'kind' | 'direction' | 'party'>, rules: Record<string, PartyRule>): Tag {
  if (p.kind === 'to-savings' || p.kind === 'from-savings') return { category: 'savings', scope: 'personal', essential: true };
  const learnt = rules[ruleId(p.party, p.direction)];
  if (learnt) return { category: learnt.category, scope: learnt.scope, essential: learnt.essential };
  if (p.direction === 'in') return { category: p.kind === 'reversal' ? 'other' : 'income', scope: 'personal', essential: true };
  if (p.kind === 'airtime') return { category: 'airtime', scope: 'personal', essential: true };
  if (p.kind === 'withdraw') return { category: 'cash', scope: 'personal', essential: false };
  for (const [rx, category, essential] of KEYWORDS) if (rx.test(p.party)) return { category, scope: 'personal', essential };
  return { category: p.kind === 'sent' ? 'people' : 'other', scope: 'personal', essential: false };
}

export const ruleId = (party: string, direction: 'in' | 'out') => `${direction}:${party.toLowerCase()}`;
