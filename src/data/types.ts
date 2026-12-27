export type Category =
  | 'food' | 'transport' | 'bills' | 'rent' | 'school' | 'health' | 'airtime'
  | 'shopping' | 'fun' | 'cash' | 'people' | 'savings' | 'income' | 'business' | 'other';

export type Scope = 'personal' | 'business';

export type Tx = {
  id: string;
  /** M-Pesa confirmation code; makes a message impossible to import twice. */
  code?: string;
  direction: 'in' | 'out';
  amount: number;
  fee: number;
  party: string;
  category: Category;
  scope: Scope;
  essential: boolean;
  at: number;
  source: 'sms' | 'paste' | 'manual';
  balance?: number;
  ventureId?: string;
  note?: string;
};

/** What the owner taught the ledger about one shop or person. */
export type PartyRule = { id: string; category: Category; scope: Scope; essential: boolean };

export const SCORE_AXES = ['demand', 'edge', 'effort', 'love'] as const;
export type ScoreAxis = (typeof SCORE_AXES)[number];

export type Idea = {
  id: string;
  title: string;
  pitch: string;
  tags: string[];
  capitalNeeded: number;
  scores: Record<ScoreAxis, number>;
  notes: { id: string; text: string; tone: 0 | 1 | 2 }[];
  createdAt: number;
  /** Set when the idea becomes a real venture. */
  launchedAt?: number;
};

export type VentureEntry = {
  id: string;
  ideaId: string;
  type: 'capital' | 'direct' | 'overhead' | 'revenue';
  amount: number;
  at: number;
  note: string;
};

export type Horizon = 'daily' | 'biweekly' | 'monthly';
export type Task = {
  id: string;
  title: string;
  horizon: Horizon;
  /** Day key of the first day of the period this task belongs to. */
  due: string;
  doneAt?: number;
  rolled: number;
  steps: { id: string; title: string; done: boolean }[];
  createdAt: number;
};

export type VoiceNote = {
  id: string;
  title: string;
  topic: string;
  tags: string[];
  transcript: string;
  summary?: string;
  seconds: number;
  /** 48 loudness values from 0 to 1, for drawing the waveform. */
  wave: number[];
  /** Id of the encrypted recording, absent when the summary was typed. */
  blobId?: string;
  at: number;
};

export type Picnic = { id: string; title: string; memory: string; place: string; at: number; photoId?: string };
export type Meeting = { id: string; club: string; note: string; at: number };
export type Connection = { id: string; name: string; role: string; industry: string; note: string; at: number };
export type Post = { id: string; topic: string; at: number };
export type Reading = {
  id: string;
  title: string;
  kind: 'paper' | 'book' | 'talk' | 'article';
  field: string;
  addedAt: number;
  finishedAt?: number;
  takeaway?: string;
};

/** One per day; the id is the day key. */
export type WellnessDay = {
  id: string;
  waterMl: number;
  vitamins: Record<string, number>;
  meals: number[];
  treats: number;
  steps?: number;
  calories?: number;
};

export type Settings = {
  id: 'settings';
  name: string;
  savingsTarget: number;
  openingSavings: number;
  dailyLimit: number;
  weeklyLimit: number;
  autoRollover: boolean;
  picnicTarget: number;
  clubs: string[];
  connectTarget: number;
  waterTarget: number;
  stepTarget: number;
  vitamins: string[];
  hideMoney: boolean;
  sound: boolean;
  haptics: boolean;
  lockAfterSec: number;
  onDeviceSpeech: boolean;
  smsImport: boolean;
  /** Messages up to this moment have been read, so deleted entries are not imported again. */
  smsSyncedAt: number;
  healthSync: boolean;
  reminders: { recap: boolean; connect: boolean; post: boolean; reading: boolean; vitamins: boolean };
};

export type Collections = {
  tx: Tx;
  rule: PartyRule;
  idea: Idea;
  entry: VentureEntry;
  task: Task;
  voice: VoiceNote;
  picnic: Picnic;
  meeting: Meeting;
  connection: Connection;
  post: Post;
  reading: Reading;
  wellness: WellnessDay;
  settings: Settings;
};
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = [
  'tx', 'rule', 'idea', 'entry', 'task', 'voice', 'picnic', 'meeting', 'connection', 'post', 'reading', 'wellness', 'settings',
];

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  name: '',
  savingsTarget: 500_000,
  openingSavings: 0,
  dailyLimit: 1_000,
  weeklyLimit: 5_000,
  autoRollover: false,
  picnicTarget: 2,
  clubs: ['Rotaract', 'Because She Can'],
  connectTarget: 10,
  waterTarget: 2_000,
  stepTarget: 8_000,
  vitamins: ['Multivitamin'],
  hideMoney: false,
  sound: true,
  haptics: true,
  lockAfterSec: 30,
  onDeviceSpeech: true,
  smsImport: false,
  smsSyncedAt: 0,
  healthSync: false,
  reminders: { recap: true, connect: true, post: true, reading: true, vitamins: true },
};
