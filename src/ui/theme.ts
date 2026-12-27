export const C = {
  candy: '#FF8FAB',
  rouge: '#FB6F92',
  blush: '#FFE5EC',
  pastel: '#FFC2D1',
  cherry: '#FFB3C6',
  linen: '#FAF8F4',
  cream: '#FFFDF9',
  ink: '#291A1D',
  burgundy: '#4D1623',
  sage: '#C4D6B0',
  butter: '#FEE387',
  /** Burgundy at reading strength on paper, for secondary text. */
  soft: '#7A4A55',
  line: '#EBD9DA',
  /** The desk the planner lies on, with one lighter and one darker thread. */
  desk: '#4D1623',
  deskLight: '#6B2838',
  /** Chart pair, checked for colour-blind separation on cream. */
  moneyIn: '#4F7F3F',
  moneyOut: '#E8537A',
} as const;

export const F = {
  display: 'Caprasimo_400Regular',
  body: 'Figtree_400Regular',
  medium: 'Figtree_500Medium',
  bold: 'Figtree_700Bold',
  hand: 'Gaegu_700Bold',
} as const;

/** The three springs used everywhere, so the whole app moves like one object. */
export const SPRING = {
  press: { damping: 14, stiffness: 420, mass: 0.6 },
  bounce: { damping: 13, stiffness: 180, mass: 0.8 },
  settle: { damping: 20, stiffness: 160, mass: 0.9 },
} as const;
