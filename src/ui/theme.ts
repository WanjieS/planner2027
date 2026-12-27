import { Easing } from 'react-native-reanimated';

/** Ivory paper, espresso ink, and one metal. Prints live on folders, ribbons and badges, and nowhere else. */
export const C = {
  canvas: '#F7F3EE',
  backdrop: '#FAF7F2',
  card: '#FFFFFF',
  parchment: '#FDFBF8',
  line: '#E7DFD5',
  /** Lines between calendar cells. */
  cell: '#EFE9E0',
  /** The unfilled part of a ring or bar. */
  bone: '#ECE6DD',
  ink: '#1E1916',
  /** Micro-labels. Too light for sentences, which use `soft`. */
  stone: '#8C8076',
  soft: '#6E6359',
  champagne: '#C5A77F',
  oxblood: '#5E1D26',
  camel: '#C2956B',
  obsidian: '#141210',
  ivory: '#FAF7F2',
} as const;

export const F = {
  serif: 'CormorantGaramond_500Medium',
  serifLight: 'CormorantGaramond_400Regular',
  serifItalic: 'CormorantGaramond_500Medium_Italic',
  body: 'DMSans_400Regular',
  medium: 'DMSans_500Medium',
  semi: 'DMSans_600SemiBold',
} as const;

/** Page gutter. Full-width blocks undo it with a negative margin. */
export const GUTTER = 22;
export const RADIUS = 16;

/** One unhurried curve for everything that moves. */
export const EASE = Easing.bezier(0.22, 1, 0.36, 1);
export const SLOW = { duration: 620, easing: EASE } as const;
export const QUICK = { duration: 320, easing: EASE } as const;
