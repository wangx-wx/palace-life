export const attributes = ['CHR', 'TAL', 'GUI', 'VIT', 'FATE'] as const;
export type Attribute = typeof attributes[number];
export type Key = Attribute | 'STA' | 'REP' | 'SIL' | 'FAV' | 'TAI';
export type OutcomeKind = 'great' | 'success' | 'partial' | 'failure' | 'free';
export type Values = Record<Key, number>;
export interface Condition {
  min?: Partial<Record<Key, number>>;
  max?: Partial<Record<Key, number>>;
  minStep?: number;
  maxRumors?: number;
  seenAny?: number[];
  any?: Condition[];
}
export interface Outcome {
  effect: Partial<Record<Key, number>>;
  flags: string[];
  rumor: boolean;
  text: string;
}
export interface Choice {
  text: string;
  check: { attr: Attribute | 'STA'; difficulty: number } | null;
  cost: Partial<Record<Key, number>>;
  require: Partial<Record<Key, number>>;
  hidden: boolean;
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
  eventId: number;
  title: string;
  choice: string;
  kind: OutcomeKind;
  text: string;
  delta: Partial<Record<Key, number>>;
  flags: string[];
  postponed?: boolean;
}
export interface PendingOutcome {
  due: number;
  eventId: number;
  choice: string;
  outcome: Outcome;
  priorFlags: string[];
}
export interface GameState {
  version: 1;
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
  phase: 'choice' | 'result' | 'finished';
  currentEventId: number | null;
  history: HistoryEntry[];
  pending: PendingOutcome | null;
  lifeSaved: boolean;
  death: string | null;
}
