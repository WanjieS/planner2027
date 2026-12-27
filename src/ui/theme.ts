import { Easing } from 'react-native-reanimated';

/** Paper on a warm desk, cream panels, burgundy bars, and red for whatever needs the eye. */
export const C = {
  /** The page. */
  canvas: '#F0EBE2',
  /** What lies around the page on a tablet. */
  desk: '#A08C73',
  /** Panels. */
  card: '#E4D4BA',
  /** Inputs, chips and quiet notes. */
  parchment: '#F8F4EC',
  line: '#CFC0A8',
  /** Lines between calendar cells. */
  cell: '#D8CAB4',
  /** The unfilled part of a ring or bar. */
  bone: '#D2BF9F',
  /** Empty tracks and handles. */
  track: '#C4B091',
  /** Edges of empty boxes, and days of another month. */
  faint: '#9A8468',
  ink: '#1B1210',
  /** Captions. */
  stone: '#6B5444',
  soft: '#5C483C',
  /** Today, new, late, or worth a look. */
  red: '#A1161B',
  /** Bars, buttons and anything switched on. */
  wine: '#58131A',
  deep: '#36060B',
  /** Words on burgundy. */
  ivory: '#F6EBD9',
  tan: '#D9C3A0',
  camel: '#94663A',
} as const;

export const F = {
  serif: 'InstrumentSerif_400Regular',
  serifItalic: 'InstrumentSerif_400Regular_Italic',
  script: 'PinyonScript_400Regular',
  /** Condensed capitals for headlines. */
  head: 'BebasNeue_400Regular',
  /** Typewriter, for captions. */
  type: 'CourierPrime_700Bold',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semi: 'DMSans_600SemiBold',
} as const;

/** Page gutter. Full-width blocks undo it with a negative margin. */
export const GUTTER = 22;
export const RADIUS = 22;

/** One unhurried curve for everything that moves. */
export const EASE = Easing.bezier(0.22, 1, 0.36, 1);
export const SLOW = { duration: 620, easing: EASE } as const;
export const QUICK = { duration: 320, easing: EASE } as const;
