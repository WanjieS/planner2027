/** Pink on white. One field of pink at the top of each page, ink for reading, nothing else competing. */
export const C = {
  rouge: '#FB6F92',
  candy: '#FF8FAB',
  cherry: '#FFB3C6',
  pastel: '#FFC2D1',
  blush: '#FFE5EC',
  /** Quiet fill for fields and rows. */
  mist: '#FFF4F7',
  white: '#FFFFFF',
  ink: '#291A1D',
  burgundy: '#4D1623',
  /** Secondary text, readable on white and on every pink above. */
  soft: '#70474F',
  /** Links and warnings on white. */
  link: '#B8295A',
  line: '#F5DCE3',
} as const;

export const F = {
  body: 'InstrumentSans_400Regular',
  medium: 'InstrumentSans_500Medium',
  semi: 'InstrumentSans_600SemiBold',
  bold: 'InstrumentSans_700Bold',
} as const;

/** Page gutter. Full-width blocks undo it with a negative margin. */
export const GUTTER = 20;

export const SPRING = {
  press: { damping: 22, stiffness: 480, mass: 0.6 },
  settle: { damping: 26, stiffness: 240, mass: 0.8 },
} as const;
