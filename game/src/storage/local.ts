import { eventById, origins, talentById } from '../data';
import { advance, clamp, initialNpcs, startAct3 } from '../core/game';
import { npcIds, ranks, type GameState, type Key, type HistoryEntry, type PendingOutcome } from '../core/types';

const saveKey = 'palace-life:run:v3';
const previousKey = 'palace-life:run:v2';
const legacyKey = 'palace-life:run:v1';
const keys = ['CHR', 'TAL', 'GUI', 'VIT', 'FATE', 'STA', 'REP', 'SIL', 'FAV', 'TAI'] as Key[];
const kinds = ['great', 'success', 'partial', 'failure', 'free'];
const stringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');
const integer = (value: unknown, min = 0, max = Infinity) => Number.isInteger(value) && Number(value) >= min && Number(value) <= max;
const validDelta = (value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && Object.entries(value).every(([key, amount]) => keys.includes(key as Key) && Number.isFinite(amount));
const validOutcome = (value: PendingOutcome['outcome']) => value && validDelta(value.effect) && stringArray(value.flags) && typeof value.text === 'string' && typeof value.rumor === 'boolean';
const validHistory = (entry: HistoryEntry) => entry && (entry.eventId === null ? entry.source === 'settlement' : eventById.has(entry.eventId))
  && typeof entry.title === 'string' && typeof entry.choice === 'string' && typeof entry.text === 'string'
  && kinds.includes(entry.kind) && integer(entry.step, 1) && validDelta(entry.delta) && stringArray(entry.flags)
  && (entry.postponed === undefined || typeof entry.postponed === 'boolean');

function validateBase(state: GameState) {
  if (!state || typeof state.name !== 'string' || !origins.some(origin => origin.id === state.originId)
    || !integer(state.seed, 0, 4294967295) || !integer(state.rng, 0, 4294967295)
    || !integer(state.allocationPoints, 0, 40) || !integer(state.step, 1) || !integer(state.maxSteps, 1)
    || state.step > state.maxSteps || !state.values || !keys.every(key => Number.isFinite(state.values[key]) && clamp(key, state.values[key]) === state.values[key])
    || !Array.isArray(state.talents) || !state.talents.every(id => talentById.has(id)) || new Set(state.talents).size !== state.talents.length
    || !stringArray(state.flags) || !stringArray(state.rumors) || state.rumors.length > 3 || new Set(state.rumors).size !== state.rumors.length
    || !state.rumors.every((rumor, index) => rumor === `rumor_${index + 1}` && state.flags.includes(rumor))
    || !Array.isArray(state.history) || !state.history.every(validHistory)
    || !state.lastSeen || Array.isArray(state.lastSeen) || typeof state.lastSeen !== 'object'
    || !Object.entries(state.lastSeen).every(([id, turn]) => eventById.has(Number(id)) && integer(turn, 1))
    || (state.currentEventId !== null && !eventById.has(state.currentEventId))
    || typeof state.lifeSaved !== 'boolean' || (state.death !== null && typeof state.death !== 'string')) throw new Error('存档格式不完整。');
}

function migrateLegacy(input: unknown): GameState {
  const old = input as GameState & { pending: (PendingOutcome & { due: number }) | null };
  validateBase(old);
  if (![16, 20].includes(old.maxSteps) || !['choice', 'result', 'finished'].includes(old.phase)
    || !old.history.every(entry => entry.eventId !== null && (eventById.get(entry.eventId)?.act ?? 1) === 1 && entry.step <= old.step)
    || (old.phase === 'finished' ? old.currentEventId !== null : old.currentEventId === null)) throw new Error('旧日记格式不完整。');
  if (old.pending !== null && (!old.pending || !integer(old.pending.due, old.step + 1, old.step + 3)
    || !eventById.get(old.pending.eventId)?.choices.some(choice => choice.text === old.pending!.choice)
    || !stringArray(old.pending.priorFlags) || !validOutcome(old.pending.outcome))) throw new Error('旧日记的处分不完整。');
  const firstFavor = old.history.find(entry => (entry.delta.FAV ?? 0) > 0);
  const state: GameState = {
    ...old, version: 3, lateLife: null, succession: null, ending: null, act: 1, age: 14 + (old.step - 1) / 4, turn: old.step, rank: '宫女', route: 'open',
    promotionQualified: old.flags.includes('官女子') && !old.flags.includes('选择留下'),
    pregnancy: null, children: [], npcs: initialNpcs(old.flags), demoteCounter: 0,
    firstFavorAge: firstFavor ? 14 + (firstFavor.step - 1) / 4 : null, lastIntimacyAge: null,
    talentUses: { favorHalvings: 2, grudges: [] }, eventQueue: [], currentContextId: null, endReason: old.death,
    annual: { salaryPeriodsPaid: 1, interacted: false, mainResolved: old.phase !== 'choice', rankChanged: false, followups: 0 },
    history: old.history.map(entry => ({ ...entry, source: 'event', act: 1, age: 14 + (entry.step - 1) / 4, turn: entry.step })),
    pending: old.pending ? { dueTurn: old.pending.due, eventId: old.pending.eventId, choice: old.pending.choice, outcome: old.pending.outcome, priorFlags: old.pending.priorFlags } : null,
  };
  if (old.phase === 'finished' && !old.death) {
    const last = state.history.at(-1);
    if (!last?.eventId) throw new Error('旧日记缺少最后一页。');
    state.phase = 'result'; state.currentEventId = last.eventId;
    if (state.step >= state.maxSteps) return advance(state);
  }
  return state;
}

export function parseSave(text: string): GameState {
  const input = JSON.parse(text);
  const inputVersion = input?.version;
  const state: GameState = input?.version === 1 ? migrateLegacy(input) : input;
  validateBase(state);
  if ((state as { version: number }).version === 2) {
    const annual = state.annual as unknown as { salaryPaid: boolean; interacted: boolean; mainResolved: boolean; rankChanged: boolean; followups: number };
    state.version = 3; state.lateLife = null; state.succession = null; state.ending = null;
    state.annual = { salaryPeriodsPaid: annual.salaryPaid ? 1 : 0, interacted: annual.interacted, mainResolved: annual.mainResolved, rankChanged: annual.rankChanged, followups: annual.followups };
    state.children = state.children.map((child, index) => ({ ...child, name: `第${index + 1}位${child.royal ? '皇嗣' : '晚辈'}`, adoptedByPlayer: false, relation: 0,
      registered: child.royal && state.history.some(entry => entry.eventId === 2040 && entry.contextId === child.id && entry.flags.includes('did_register_royal_child')) }));
  }
  if (inputVersion < 3 && state.phase === 'finished') state.ending ??= { kind: state.death ? 'death' : 'leave_palace', title: state.death ?? '出宫归家', age: state.age, ...(state.death ? { cause: state.death } : {}) };
  const maxSteps = state.act === 1 ? [16, 20] : state.act === 2 ? [26, 27] : [12];
  const paused = state.phase === 'finished' || state.phase === 'interlude';
  if (state.version !== 3 || ![1, 2, 3].includes(state.act) || !maxSteps.includes(state.maxSteps)
    || !Number.isFinite(state.age) || state.age < 14 || state.age > 69 || !integer(state.age * 4)
    || !integer(state.turn, 1) || !ranks.includes(state.rank) || !['open', 'consort', 'service', 'left'].includes(state.route)
    || typeof state.promotionQualified !== 'boolean' || !['choice', 'result', 'finished', 'interlude'].includes(state.phase)
    || (paused ? state.currentEventId !== null : state.currentEventId === null)
    || (state.phase === 'interlude' && (state.act !== 3 || state.age !== 45 || state.death !== null || state.endReason !== null))
    || (state.currentEventId !== null && (eventById.get(state.currentEventId)?.act ?? 1) !== state.act)
    || (state.phase === 'result' && (!state.history.length || state.history.at(-1)?.eventId !== state.currentEventId))
    || !state.history.every(entry => integer(entry.turn, 1, state.turn) && Number.isFinite(entry.age) && integer(entry.act, 1, 3))
    || !Object.values(state.lastSeen).every(turn => turn <= state.turn)
    || !integer(state.demoteCounter) || !(state.firstFavorAge === null || Number.isFinite(state.firstFavorAge) && state.firstFavorAge >= 14 && state.firstFavorAge <= state.age)
    || !(state.lastIntimacyAge === null || Number.isFinite(state.lastIntimacyAge) && state.lastIntimacyAge <= state.age + 1)
    || !state.npcs || !npcIds.every(id => typeof state.npcs[id]?.alive === 'boolean' && integer(state.npcs[id]?.relation, -2, 2))
    || !Array.isArray(state.children) || new Set(state.children.map(child => child?.id)).size !== state.children.length
    || !state.children.every(child => child && typeof child.id === 'string' && typeof child.alive === 'boolean' && typeof child.royal === 'boolean'
      && Number.isFinite(child.bornAge) && child.bornAge >= 0 && child.bornAge <= state.age + 1
      && ['birth', 'entrusted'].includes(child.kinship) && ['player', 'outside', ...npcIds].includes(child.guardian))
    || !(state.pregnancy === null || state.pregnancy && typeof state.pregnancy.id === 'string' && integer(state.pregnancy.openedTurn, 1, state.turn) && ['ordinary', 'high'].includes(state.pregnancy.risk))
    || !state.talentUses || !integer(state.talentUses.favorHalvings, 0, 2) || !Array.isArray(state.talentUses.grudges) || !state.talentUses.grudges.every(id => npcIds.includes(id))
    || !Array.isArray(state.eventQueue) || !state.eventQueue.every(item => item && eventById.has(item.eventId) && integer(item.queuedTurn, 1, state.turn) && (item.contextId === undefined || typeof item.contextId === 'string'))
    || !(state.currentContextId === null || typeof state.currentContextId === 'string')
    || !state.annual || !integer(state.annual.salaryPeriodsPaid, 0, state.act === 3 ? 2 : 1) || !['interacted', 'mainResolved', 'rankChanged'].every(key => typeof state.annual[key as keyof typeof state.annual] === 'boolean') || !integer(state.annual.followups, 0, 3)
    || !(state.endReason === null || typeof state.endReason === 'string')
    || state.route === 'service' && state.rank !== '宫女'
    || state.talents.includes(23) && state.values.VIT > 9) throw new Error('多幕日记格式不完整。');
  if (!state.children.every(child => typeof child.name === 'string' && typeof child.registered === 'boolean' && typeof child.adoptedByPlayer === 'boolean'
    && integer(child.relation, -2, 2) && (!child.adoptedByPlayer || child.royal && child.kinship === 'entrusted'))) throw new Error('子嗣名分不完整。');
  if (state.act === 3 && state.phase !== 'interlude' && !state.death && !state.lateLife) throw new Error('晚年身份缺失。');
  if (state.lateLife) {
    const late = state.lateLife;
    if (!['service', 'consort', 'dowager_consort', 'empress_dowager', 'empress_regnant'].includes(late.title)
      || !['none', 'cold_palace', 'detained'].includes(late.restriction) || !['none', 'active', 'returned', 'overreach'].includes(late.regency)
      || !['none', 'seeking', 'clan', 'military', 'mandate', 'crowned', 'withdrawn', 'failed'].includes(late.usurpation)
      || !['none', 'retire', 'monastic'].includes(late.approvedExit) || typeof late.regencyMandate !== 'boolean'
      || late.nomineeChildId !== null && !state.children.some(c => c.id === late.nomineeChildId && c.royal && c.registered)) throw new Error('晚年名分不完整。');
  }
  if (state.succession) {
    const heir = state.succession.heir;
    if (!state.lateLife || state.npcs.emperor.alive || !Number.isFinite(state.succession.changedAge) || state.succession.changedAge > state.age + 1
      || typeof heir?.name !== 'string' || typeof heir.alive !== 'boolean' || !integer(heir.relation, -2, 2)
      || !Number.isFinite(heir.bornAge) || heir.bornAge > state.succession.changedAge || heir.childId !== null && !state.children.some(c => c.id === heir.childId && c.royal && c.registered)) throw new Error('继承记录不完整。');
    if (state.lateLife.regency === 'active' && (!state.lateLife.regencyMandate || state.lateLife.title !== 'empress_dowager' || !heir.alive)) throw new Error('摄政缺少合法前提。');
  }
  const endingKinds = ['death', 'leave_palace', 'usurpation_failed', 'monastic', 'empress_regnant', 'confined', 'regent', 'dowager_retired', 'child_support', 'dowager_consort', 'consort_life', 'service_retired', 'service_life'];
  if (state.ending && (!endingKinds.includes(state.ending.kind) || typeof state.ending.title !== 'string' || state.ending.age !== state.age
    || (state.ending.kind === 'death') !== !!state.death)) throw new Error('终止记录与人生事实不一致。');
  if (state.phase === 'finished' && (!state.ending || !state.endReason) || state.phase === 'choice' && state.death) throw new Error('结束状态不完整。');
  if (state.pending !== null && (!state.pending || !integer(state.pending.dueTurn, state.turn + 1, state.turn + 3)
    || !eventById.get(state.pending.eventId)?.choices.some(choice => choice.text === state.pending!.choice)
    || !stringArray(state.pending.priorFlags) || !validOutcome(state.pending.outcome))) throw new Error('日记中的未结处分不完整。');
  return state.phase === 'interlude' ? startAct3(state) : state;
}

export function readRun(storage?: Pick<Storage, 'getItem'>): { state: GameState | null; error: string } {
  try {
    const source = storage ?? globalThis.localStorage;
    const text = source.getItem(saveKey) ?? source.getItem(previousKey) ?? source.getItem(legacyKey);
    return { state: text ? parseSave(text) : null, error: '' };
  } catch {
    return { state: null, error: '这份旧日记暂时无法读取，可以重新入宫。' };
  }
}

export function writeRun(state: GameState, storage?: Pick<Storage, 'setItem'>): boolean {
  try {
    (storage ?? globalThis.localStorage).setItem(saveKey, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
