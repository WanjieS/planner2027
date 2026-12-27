import type { Affirmation } from '../data/types';

const BUILT_IN = [
  'I move at my own pace, and I still arrive.',
  'What I build quietly today will speak for me later.',
  'I am allowed to want more and to rest while I get there.',
  'My money listens to me.',
  'I walk into rooms as someone who belongs in them.',
  'One finished thing is worth ten perfect plans.',
  'I learn in public and I grow in private.',
  'I keep the promises I make to myself.',
  'Softness and ambition both live here.',
  'I do not chase. I prepare, and I am ready when it comes.',
];

export type Line = { id: string; text: string; own: boolean };

/** The ones the app comes with, as edited by the owner, followed by the owner's own. */
export function affirmations(saved: Affirmation[]): Line[] {
  const byId = new Map(saved.map((a) => [a.id, a]));
  const base = BUILT_IN.flatMap((text, i) => {
    const mine = byId.get(`b${i}`);
    return mine?.hidden ? [] : [{ id: `b${i}`, text: mine?.text ?? text, own: !!mine }];
  });
  const own = saved.filter((a) => !a.hidden && !/^b\d+$/.test(a.id)).sort((a, b) => a.createdAt - b.createdAt).map((a) => ({ id: a.id, text: a.text, own: true }));
  const list = [...own.reverse(), ...base];
  return list.length ? list : [{ id: 'b0', text: BUILT_IN[0]!, own: false }];
}
