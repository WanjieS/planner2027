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

export const PILLAR_IDS = ['money', 'ceo', 'career', 'academics', 'social', 'wellness', 'bsc', 'opps'] as const;
export type Pillar = (typeof PILLAR_IDS)[number];

/** Where a dated item is shown, besides the pillar pages it is filed under. */
export const SURFACES = ['daily', 'weekly', 'calendar', 'todo', 'rundown'] as const;
export type Surface = (typeof SURFACES)[number];
export type ItemType = 'task' | 'block' | 'event' | 'deadline';

/** Anything made with quick entry. It is stored once and appears wherever `show` and `pillars` say. */
export type Item = {
  id: string;
  title: string;
  type: ItemType;
  /** Day key. */
  date: string;
  /** Minutes after midnight. */
  start?: number;
  end?: number;
  notes: string;
  pillars: Pillar[];
  show: Surface[];
  doneAt?: number;
  createdAt: number;
  updatedAt: number;
  /** The copy in Google Calendar, once there is one. `off` means it was deleted there, so leave it be. */
  google?: { id: string; pushedAt: number; off?: boolean };
};

/** Ids b0, b1 and so on replace the built-in lines. Any other id is the owner's own. */
export type Affirmation = { id: string; text: string; createdAt: number; hidden?: boolean };

export type Want = { id: string; kind: 'need' | 'want'; title: string; cost: number; coolUntil?: number; createdAt: number; boughtAt?: number; txId?: string };

export const OPPORTUNITY_KINDS = ['job', 'internship', 'hackathon', 'scholarship', 'leadership'] as const;
export const OPPORTUNITY_STAGES = ['saved', 'applied', 'interviewing', 'won'] as const;
export type OpportunityStage = (typeof OPPORTUNITY_STAGES)[number];
export type Opportunity = { id: string; title: string; org: string; kind: (typeof OPPORTUNITY_KINDS)[number]; stage: OpportunityStage; /** Day key to apply by. */ deadline?: string; link: string; notes: string; createdAt: number };

/** One a day; the id is the day key. */
export type CheckIn = { id: string; question: string; answer: string; reply?: string; at: number };

/** A copy of one Google Calendar event, kept in the encrypted database and refreshed on each sync. */
export type GEvent = { id: string; title: string; start: number; end: number; allDay: boolean; /** Day keys, for all-day events. The end is exclusive. */ startDay?: string; endDay?: string };

export type ProviderId = 'notion' | 'drive' | 'gmail';
/** One thing worth seeing from a connected tool. */
export type CrmRecord = { id: string; provider: ProviderId; kind: 'followup' | 'doc'; title: string; stage?: string; at?: number; url?: string };

export type SlackChannel = { id: string; name: string };
/** A copy of one Slack message, kept in the encrypted database for a month. */
export type SlackMessage = { id: string; channel: string; channelName: string; author: string; text: string; at: number; url: string; replies?: number; /** Names the owner, or calls everyone. */ mention?: boolean; mine?: boolean };
/** Work set in Google Classroom, and whether the owner has handed it in. */
export type Classwork = { id: string; course: string; title: string; due?: number; url?: string; done: boolean; grade?: number; points?: number };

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
  /** Android blocks screenshots of the open planner unless this is on. */
  screenshots: boolean;
  haptics: boolean;
  lockAfterSec: number;
  onDeviceSpeech: boolean;
  smsImport: boolean;
  /** Messages up to this moment have been read, so deleted entries are not imported again. */
  smsSyncedAt: number;
  healthSync: boolean;
  reminders: { recap: boolean; connect: boolean; post: boolean; reading: boolean; vitamins: boolean; apply: boolean };
  /** Hours of the day for the two nudges to apply. */
  applyHours: { first: number; last: number };
  folders: { order: string[]; hidden: string[]; small: boolean };
  /** Google Calendar. The sign-in itself is in the phone's secure storage, never here. */
  calendar: { on: boolean; push: boolean; syncedAt: number; /** Events to delete there, because their item was deleted here. */ gone: string[] };
  /** Classroom has its own sign-in, since a school account is often not the everyday one. */
  classroom: { on: boolean; syncedAt: number; problem?: string };
  /** The token is in the phone's secure storage, never here. */
  slack: { on: boolean; team: string; url: string; userId: string; channels: SlackChannel[]; names: Record<string, string>; syncedAt: number; seenAt: number; problem?: string };
  /** When each other tool was last read. Being listed means it is connected. */
  tools: Partial<Record<ProviderId, { syncedAt: number; problem?: string }>>;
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
  item: Item;
  affirmation: Affirmation;
  want: Want;
  slack: SlackMessage;
  classwork: Classwork;
  opportunity: Opportunity;
  checkin: CheckIn;
  gevent: GEvent;
  crm: CrmRecord;
  settings: Settings;
};
export type CollectionName = keyof Collections;
export const COLLECTIONS: CollectionName[] = [
  'tx', 'rule', 'idea', 'entry', 'task', 'voice', 'picnic', 'meeting', 'connection', 'post', 'reading', 'wellness',
  'item', 'affirmation', 'want', 'slack', 'classwork', 'opportunity', 'checkin', 'gevent', 'crm', 'settings',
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
  screenshots: false,
  haptics: true,
  lockAfterSec: 30,
  onDeviceSpeech: true,
  smsImport: false,
  smsSyncedAt: 0,
  healthSync: false,
  reminders: { recap: true, connect: true, post: true, reading: true, vitamins: true, apply: true },
  applyHours: { first: 18, last: 21 },
  folders: { order: [], hidden: [], small: false },
  calendar: { on: false, push: false, syncedAt: 0, gone: [] },
  classroom: { on: false, syncedAt: 0 },
  slack: { on: false, team: '', url: '', userId: '', channels: [], names: {}, syncedAt: 0, seenAt: 0 },
  tools: {},
};
