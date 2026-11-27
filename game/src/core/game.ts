import { events, eventById, origins, talentById, rules } from '../data';
import { attributes, type Attribute, type Choice, type Condition, type GameEvent, type GameState, type Key, type Outcome, type OutcomeKind, type Values } from './types';
import { adjustOutcome, checkModifiers, eligibleTalents, hasTalent, startingEffects } from './talents';

export function random(state: { rng: number }): number {
  state.rng = (Math.imul(1664525, state.rng) + 1013904223) >>> 0;
  return state.rng / 4294967296;
}

export function roundEven(value: number): number {
  const floor = Math.floor(value);
  return value - floor === 0.5 ? floor + Math.abs(floor % 2) : Math.round(value);
}

export function clamp(key: Key, value: number): number {
  if (key === 'REP') return Math.max(rules.reputationMin, Math.min(rules.reputationMax, value));
  if (key === 'SIL') return Math.max(0, value);
  if (key === 'FAV' || key === 'TAI') return Math.max(0, Math.min(100, value));
  return Math.max(0, Math.min(key === 'STA' ? 9 : rules.attributeCap, value));
}

export function conditionMatches(condition: Condition, state: GameState): boolean {
  return Object.entries(condition.min ?? {}).every(([key, value]) => state.values[key as Key] >= value)
    && Object.entries(condition.max ?? {}).every(([key, value]) => state.values[key as Key] <= value)
    && (condition.minStep === undefined || state.step >= condition.minStep)
    && (condition.maxRumors === undefined || state.rumors.length <= condition.maxRumors)
    && (!condition.seenAny || condition.seenAny.some(id => state.lastSeen[id] !== undefined))
    && (!condition.any || condition.any.some(child => conditionMatches(child, state)));
}

export function choiceVisible(choice: Choice, state: GameState): boolean {
  return Object.entries(choice.require).every(([key, minimum]) => {
    const requirement = choice.hidden && hasTalent(state, '洞察') && minimum === 9 ? 7 : minimum;
    return state.values[key as Key] >= requirement;
  });
}

export function choiceAffordable(choice: Choice, state: GameState): boolean {
  return Object.entries(choice.cost).every(([key, cost]) => state.values[key as Key] >= cost);
}

export function resolve(value: number, difficulty: number, luck: number): OutcomeKind {
  if (value >= difficulty + 3) return 'great';
  if (value >= difficulty) return 'success';
  if (difficulty - value <= luck / 2) return 'partial';
  return 'failure';
}

export function evaluateChoice(event: GameEvent, choice: Choice, state: GameState): { kind: OutcomeKind; value: number; difficulty: number } {
  if (!choice.check) return { kind: 'free', value: 0, difficulty: 0 };
  const modifiers = checkModifiers(state, event, choice);
  const value = state.values[choice.check.attr] + rules.valueBase + modifiers.value;
  const difficulty = choice.check.difficulty * rules.difficultyScale + modifiers.difficulty;
  return { kind: resolve(value, difficulty, state.values.FATE), value, difficulty };
}

export function visibleRisk(event: GameEvent, choice: Choice, state: GameState): string {
  const insight = state.values.GUI + (hasTalent(state, '会看眼色') ? 2 : 0);
  if (!choice.check || insight < 4) return '';
  const { value, difficulty } = evaluateChoice(event, choice, state);
  const gap = difficulty - value;
  if (insight < 7) return gap > state.values.FATE / 2 ? '凶险' : gap > 0 ? '需小心' : '寻常';
  return gap > state.values.FATE / 2 ? '恐怕难成' : gap > 0 ? '能过关，需付代价' : '你有把握';
}

function addFlags(state: GameState, flags: string[]) {
  state.flags = [...new Set([...state.flags, ...flags])];
}

function applyValues(state: GameState, effect: Partial<Values>, scaleRep = false) {
  for (const [rawKey, rawValue] of Object.entries(effect)) {
    const key = rawKey as Key;
    let value = rawValue;
    if (scaleRep && key === 'REP') {
      value = roundEven(value * rules.reputationScale);
      if (rawValue > 0) value = Math.max(1, value);
    }
    const next = state.values[key] + value;
    state.values[key] = clamp(key, next);
    if (attributes.includes(key as Attribute) && next < 0) addFlags(state, ['attribute_floored']);
  }
}

function fatalCause(state: GameState, eventId: number, choice: string, outcome: Outcome, priorFlags: string[]): string | null {
  const rule = rules.deathRules.find(rule => rule.event === eventId && rule.choice === choice);
  const repAfter = clamp('REP', state.values.REP + roundEven((outcome.effect.REP ?? 0) * rules.reputationScale));
  return rule && priorFlags.includes(rule.priorFlag) && outcome.flags.includes(rule.punishmentFlag) && repAfter <= rule.threshold ? rule.cause : null;
}

function settle(state: GameState, event: GameEvent, choice: string, outcome: Outcome, kind: OutcomeKind, priorFlags: string[]): { kind: OutcomeKind; text: string; flags: string[] } {
  let effective = outcome;
  let text = outcome.text;
  const cause = kind === 'failure' ? fatalCause(state, event.id, choice, outcome, priorFlags) : null;
  if (cause && hasTalent(state, '命硬') && !state.lifeSaved) {
    state.lifeSaved = true;
    effective = adjustOutcome(state, event, event.choices.find(item => item.text === choice)!.partial);
    for (const key of Object.keys(effective.effect) as Key[]) {
      if ((effective.effect[key] ?? 0) < 0) effective.effect[key] = Math.floor(effective.effect[key]! * 1.5);
    }
    effective.flags.push('命硬救回');
    kind = 'partial';
    text = `你从鬼门关前挣了回来。这一次，伤得更重。${effective.text}`;
  } else if (cause) {
    state.death = cause;
    text = `${text} 这一次，宫门再也没有为你打开。`;
  }
  applyValues(state, effective.effect, true);
  addFlags(state, effective.flags);
  if (effective.rumor && state.rumors.length < 3) {
    const next = `rumor_${state.rumors.length + 1}`;
    state.rumors.push(next);
    addFlags(state, [next]);
  }
  return { kind, text, flags: [...effective.flags] };
}

function delta(before: Values, after: Values): Partial<Values> {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => value !== before[key as Key])
    .map(([key, value]) => [key, value - before[key as Key]]));
}

function settlePending(state: GameState) {
  if (!state.pending) return;
  const pending = state.pending;
  state.pending = null;
  const event = eventById.get(pending.eventId)!;
  const before = { ...state.values };
  const result = settle(state, event, pending.choice, pending.outcome, 'failure', pending.priorFlags);
  state.history.push({ step: state.step, eventId: event.id, title: '迟来的处分', choice: pending.choice,
    ...result, delta: delta(before, state.values) });
}

function drawEvent(state: GameState): number {
  const candidates = events.filter(event => {
    const last = state.lastSeen[event.id];
    const condition = structuredClone(event.condition);
    if (event.id === 1060 && hasTalent(state, '学业好')) condition.min!.REP = condition.min!.REP! - 5;
    return !(event.once && last !== undefined) && (last === undefined || state.step - last >= rules.cooldown)
      && conditionMatches(condition, state)
      && event.choices.some(choice => choiceVisible(choice, state) && choiceAffordable(choice, state));
  });
  if (!candidates.length) throw new Error('这一步没有可用事件，请检查事件数据。');
  let ticket = random(state) * candidates.reduce((sum, event) => sum + event.weight, 0);
  return candidates.find(event => (ticket -= event.weight) < 0)!.id;
}

export function createGame(name: string, originId: string, allocation: Record<Attribute, number>, selected: number[], seed: number, allocationPoints = rules.allocationPoints): GameState {
  const origin = origins.find(origin => origin.id === originId);
  if (!origin) throw new Error('请选择出身。');
  if (attributes.some(key => !Number.isInteger(allocation[key]) || allocation[key] < 0 || allocation[key] > rules.allocationCap)
    || attributes.reduce((sum, key) => sum + allocation[key], 0) !== allocationPoints) throw new Error('请分完资质点数，每项最多八点。');
  let budget = 4;
  const checked: number[] = [];
  for (const id of selected) {
    if (!eligibleTalents(checked, budget).some(talent => talent.id === id)) throw new Error('性情点数或互斥规则不符。');
    checked.push(id);
    budget -= talentById.get(id)!.points;
  }
  if (budget > 0 && eligibleTalents(checked, budget).length) throw new Error('请选择完四点性情。');
  const state: GameState = {
    version: 1, name: name.trim().slice(0, 16) || '清禾', originId, seed: seed >>> 0, rng: seed >>> 0,
    allocationPoints, talents: [...selected], values: { ...allocation, STA: origin.status, REP: origin.reputation, SIL: origin.silver, FAV: 0, TAI: 0 },
    flags: [], rumors: [], lastSeen: {}, step: 1, maxSteps: rules.steps + (selected.some(id => talentById.get(id)?.name === '熬得住') ? 4 : 0),
    phase: 'choice', currentEventId: null, history: [], pending: null, lifeSaved: false, death: null,
  };
  applyValues(state, origin.bonus);
  applyValues(state, startingEffects(selected));
  if (hasTalent(state, '野心')) addFlags(state, ['野心', 'enemy_gugu', 'enemy_li_gonggong', 'enemy_guifei']);
  applyValues(state, { SIL: rules.salary * (hasTalent(state, '会攒钱') ? 1.5 : 1) });
  state.currentEventId = drawEvent(state);
  return state;
}

export function choose(state: GameState, choiceIndex: number): GameState {
  if (state.phase !== 'choice' || state.currentEventId === null) throw new Error('这一步已经落定。');
  const event = eventById.get(state.currentEventId)!;
  const choice = event.choices[choiceIndex];
  if (!choice || !choiceVisible(choice, state) || !choiceAffordable(choice, state)) throw new Error('当前无法选择这一项。');
  const next = structuredClone(state);
  const before = { ...next.values };
  const priorFlags = [...next.flags];
  const result = evaluateChoice(event, choice, next);
  applyValues(next, Object.fromEntries(Object.entries(choice.cost).map(([key, cost]) => [key, -cost])));
  const costDelta = delta(before, next.values);
  let outcome = result.kind === 'failure' ? choice.failure : result.kind === 'partial' ? choice.partial
    : result.kind === 'great' ? choice.great ?? choice.success : choice.success;
  outcome = adjustOutcome(next, event, outcome);
  let settled = { kind: result.kind, text: outcome.text, flags: [...outcome.flags] };
  let ownBefore = { ...next.values };
  let postponed = false;
  if (result.kind === 'failure' && hasTalent(next, '隐忍') && !next.pending) {
    next.pending = { due: next.step + 3, eventId: event.id, choice: choice.text, outcome, priorFlags };
    addFlags(next, outcome.flags);
    settled.text = `你暂时压下了这件事。处分将在三季后追来；在那之前再失手，旧账会一并结算。`;
    postponed = true;
  } else {
    if (result.kind === 'failure' && next.pending) settlePending(next);
    ownBefore = { ...next.values };
    if (!next.death) settled = settle(next, event, choice.text, outcome, result.kind, priorFlags);
    else settled = { kind: 'failure', text: '旧日的处分先追了上来。眼前这件事，没能再继续。', flags: [] };
  }
  const ownDelta = delta(ownBefore, next.values);
  for (const [key, amount] of Object.entries(costDelta)) ownDelta[key as Key] = (ownDelta[key as Key] ?? 0) + amount;
  next.lastSeen[event.id] = next.step;
  next.history.push({ step: next.step, eventId: event.id, title: event.title, choice: choice.text, ...settled,
    delta: ownDelta, postponed });
  next.phase = 'result';
  return next;
}

export function advance(state: GameState): GameState {
  if (state.phase !== 'result') throw new Error('先决定眼前这件事。');
  const next = structuredClone(state);
  const leaving = next.flags.includes('官女子') && !next.flags.includes('选择留下');
  if (next.death || next.step >= next.maxSteps || leaving) {
    if (!next.death) settlePending(next);
    next.phase = 'finished';
    next.currentEventId = null;
    return next;
  }
  next.step += 1;
  if (next.pending && next.pending.due <= next.step) settlePending(next);
  if (next.death) {
    next.phase = 'finished';
    next.currentEventId = null;
    return next;
  }
  applyValues(next, { SIL: rules.salary * (hasTalent(next, '会攒钱') ? 1.5 : 1) });
  next.currentEventId = drawEvent(next);
  next.phase = 'choice';
  return next;
}
