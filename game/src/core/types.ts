export const attributes = ['CHR', 'TAL', 'GUI', 'VIT', 'FATE'] as const;
export type Attribute = typeof attributes[number];
export type Key = Attribute | 'STA' | 'REP' | 'SIL' | 'FAV' | 'TAI';
export type OutcomeKind = 'great' | 'success' | 'partial' | 'failure' | 'free';
export type Values = Record<Key, number>;
export const ranks = ['宫女', '官女子', '答应', '常在', '贵人', '嫔', '妃', '贵妃', '皇贵妃', '皇后'] as const;
export type Rank = typeof ranks[number];
export type Route = 'open' | 'consort' | 'service' | 'left';
export const npcIds = ['emperor', 'queen', 'guifei', 'deifei', 'gugu', 'li_gonggong', 'doctor', 'cuier'] as const;
export type NpcId = typeof npcIds[number];
export interface LateLife {
  title: 'service' | 'consort' | 'dowager_consort' | 'empress_dowager' | 'empress_regnant';
  restriction: 'none' | 'cold_palace' | 'detained';
  regency: 'none' | 'active' | 'returned' | 'overreach';
  usurpation: 'none' | 'seeking' | 'clan' | 'military' | 'mandate' | 'crowned' | 'withdrawn' | 'failed';
  nomineeChildId: string | null;
  regencyMandate: boolean;
  approvedExit: 'none' | 'retire' | 'monastic';
}
export interface Succession { changedAge: number; heir: { childId: string | null; name: string; bornAge: number; alive: boolean; relation: number } }
export interface Ending { kind: string; title: string; age: number; cause?: string; beneficiary?: string }
export interface Child {
  id: string;
  bornAge: number;
  alive: boolean;
  kinship: 'birth' | 'entrusted';
  royal: boolean;
  guardian: 'player' | NpcId | 'outside';
  name: string;
  registered: boolean;
  adoptedByPlayer: boolean;
  relation: number;
}
export interface Pregnancy { id: string; openedTurn: number; risk: 'ordinary' | 'high' }
export interface Condition {
  min?: Partial<Record<Key, number>>;
  max?: Partial<Record<Key, number>>;
  minStep?: number;
  maxStep?: number;
  minAge?: number;
  maxAge?: number;
  act?: number[];
  ranks?: Rank[];
  routes?: Route[];
  origins?: string[];
  requireFlags?: string[];
  excludeFlags?: string[];
  npcAlive?: NpcId[];
  npcDead?: NpcId[];
  pregnancy?: 'none' | 'eligible' | 'active' | 'highRisk';
  favorState?: 'never' | 'grace' | 'waning';
  child?: 'anyAlive' | 'birthAlive' | 'royalAlive' | 'entrustedAlive';
  talents?: number[];
  lateTitles?: LateLife['title'][];
  restrictions?: LateLife['restriction'][];
  regencies?: LateLife['regency'][];
  usurpations?: LateLife['usurpation'][];
  heir?: 'minor' | 'adult' | 'alive' | 'playerChild';
  mandate?: boolean;
  contextKind?: ('succession' | 'majority' | 'withdrawal')[];
  contextChild?: { royal?: boolean; alive?: boolean; registered?: boolean; adoptedByPlayer?: boolean };
  contextRecipient?: boolean;
  maxRumors?: number;
  seenAny?: number[];
  any?: Condition[];
  all?: Condition[];
}
export interface Outcome {
  effect: Partial<Record<Key, number>>;
  flags: string[];
  rumor: boolean;
  text: string;
  removeFlags?: string[];
  changes?: {
    rank?: Rank;
    route?: Route;
    promotionQualified?: boolean;
    pregnancy?: { risk: Pregnancy['risk'] } | null;
    addChild?: { ageYears: number; kinship: Child['kinship']; royal: boolean; guardian: Child['guardian']; name?: string; registered?: boolean; adoptedByPlayer?: boolean };
    child?: { id: string; alive?: boolean; guardian?: Child['guardian']; registered?: boolean; relationDelta?: number };
    npcs?: { id: NpcId; alive?: boolean; relationDelta?: number }[];
    lateLife?: Partial<LateLife>;
    lateAction?: 'change_dynasty' | 'nominate' | 'adopt_nominate' | 'withdraw' | 'stop_usurpation' | 'retire' | 'monastic' | 'promise';
  };
  harmedBy?: NpcId;
  enqueue?: number[];
  end?: { kind: 'leave_palace' | 'death' | 'ending'; cause?: string; condition?: Condition };
}
export interface Choice {
  id?: string;
  text: string;
  check: { attr: Attribute | 'STA'; difficulty: number } | null;
  cost: Partial<Record<Key, number>>;
  require: Partial<Record<Key, number>>;
  hidden: boolean;
  condition?: Condition;
  tags?: string[];
  targetNpc?: NpcId;
  success: Outcome;
  partial: Outcome;
  failure: Outcome;
  great?: Outcome;
}
export interface GameEvent {
  id: number;
  title: string;
  module: string;
  grade: number;
  weight: number;
  once: boolean;
  condition: Condition;
  text: string;
  choices: Choice[];
  act?: 1 | 2 | 3;
  priority?: number;
  timing?: 'main' | 'followup';
  cooldown?: number;
  tags?: string[];
  targetNpc?: NpcId;
  variants?: { condition: Condition; text: string }[];
}
export interface Origin {
  id: string;
  name: string;
  place: string;
  description: string;
  status: number;
  bonus: Partial<Record<Attribute, number>>;
  silver: number;
  reputation: number;
}
export interface Talent {
  id: number;
  name: string;
  points: number;
  effect: string;
  price: string;
  hint: string;
  exclude: string[];
  available: boolean;
}
export interface HistoryEntry {
  step: number;
  eventId: number | null;
  source?: 'event' | 'settlement';
  act?: number;
  age?: number;
  turn?: number;
  choiceId?: string;
  contextId?: string;
  rankFrom?: Rank;
  rankTo?: Rank;
  title: string;
  choice: string;
  kind: OutcomeKind;
  text: string;
  delta: Partial<Record<Key, number>>;
  flags: string[];
  postponed?: boolean;
}
export interface PendingOutcome {
  dueTurn: number;
  eventId: number;
  choice: string;
  outcome: Outcome;
  priorFlags: string[];
}
export interface GameState {
  version: 3;
  lateLife: LateLife | null;
  succession: Succession | null;
  ending: Ending | null;
  act: 1 | 2 | 3;
  age: number;
  turn: number;
  rank: Rank;
  route: Route;
  promotionQualified: boolean;
  pregnancy: Pregnancy | null;
  children: Child[];
  npcs: Record<NpcId, { alive: boolean; relation: number }>;
  demoteCounter: number;
  firstFavorAge: number | null;
  lastIntimacyAge: number | null;
  talentUses: { favorHalvings: number; grudges: NpcId[] };
  eventQueue: { eventId: number; queuedTurn: number; contextId?: string }[];
  currentContextId: string | null;
  annual: { salaryPeriodsPaid: number; interacted: boolean; mainResolved: boolean; rankChanged: boolean; followups: number };
  endReason: string | null;
  name: string;
  originId: string;
  seed: number;
  rng: number;
  allocationPoints: number;
  talents: number[];
  values: Values;
  flags: string[];
  rumors: string[];
  lastSeen: Record<string, number>;
  step: number;
  maxSteps: number;
  phase: 'choice' | 'result' | 'finished' | 'interlude';
  currentEventId: number | null;
  history: HistoryEntry[];
  pending: PendingOutcome | null;
  lifeSaved: boolean;
  death: string | null;
}
