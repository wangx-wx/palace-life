import { eventById, origins, talentById } from '../data';
import { clamp } from '../core/game';
import type { GameState, Key } from '../core/types';

const saveKey = 'palace-life:run:v1';
const keys = ['CHR', 'TAL', 'GUI', 'VIT', 'FATE', 'STA', 'REP', 'SIL', 'FAV', 'TAI'] as Key[];
const kinds = ['great', 'success', 'partial', 'failure', 'free'];
const stringArray = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === 'string');
const validDelta = (value: unknown) => value !== null && typeof value === 'object' && !Array.isArray(value)
  && Object.entries(value).every(([key, amount]) => keys.includes(key as Key) && Number.isFinite(amount));

export function parseSave(text: string): GameState {
  const state = JSON.parse(text) as GameState;
  if (!state || state.version !== 1 || typeof state.name !== 'string'
    || !origins.some(origin => origin.id === state.originId) || !Number.isInteger(state.seed) || !Number.isInteger(state.rng)
    || state.seed < 0 || state.seed > 4294967295 || state.rng < 0 || state.rng > 4294967295
    || !Number.isInteger(state.allocationPoints) || state.allocationPoints < 0 || state.allocationPoints > 40
    || !Number.isInteger(state.step) || !Number.isInteger(state.maxSteps) || state.maxSteps < 16 || state.maxSteps > 20
    || state.step < 1 || state.step > state.maxSteps || !['choice', 'result', 'finished'].includes(state.phase)
    || !state.values || !keys.every(key => Number.isFinite(state.values[key]) && clamp(key, state.values[key]) === state.values[key])
    || !Array.isArray(state.talents) || !state.talents.every(id => talentById.has(id)) || new Set(state.talents).size !== state.talents.length
    || !stringArray(state.flags) || !stringArray(state.rumors) || state.rumors.length > 3 || new Set(state.rumors).size !== state.rumors.length
    || !state.rumors.every((rumor, index) => rumor === `rumor_${index + 1}` && state.flags.includes(rumor))
    || !Array.isArray(state.history) || !state.history.every(entry => entry && eventById.has(entry.eventId)
      && typeof entry.title === 'string' && typeof entry.choice === 'string' && typeof entry.text === 'string'
      && kinds.includes(entry.kind) && Number.isInteger(entry.step) && entry.step >= 1 && entry.step <= state.step
      && validDelta(entry.delta) && stringArray(entry.flags) && (entry.postponed === undefined || typeof entry.postponed === 'boolean'))
    || !state.lastSeen || Array.isArray(state.lastSeen) || typeof state.lastSeen !== 'object'
    || !Object.entries(state.lastSeen).every(([id, step]) => eventById.has(Number(id)) && Number.isInteger(step) && step >= 1 && step <= state.step)
    || (state.currentEventId !== null && !eventById.has(state.currentEventId))
    || (state.phase === 'finished' ? state.currentEventId !== null : state.currentEventId === null)
    || (state.phase === 'result' && (!state.history.length || state.history.at(-1)?.eventId !== state.currentEventId))
    || typeof state.lifeSaved !== 'boolean' || (state.death !== null && typeof state.death !== 'string')) {
    throw new Error('存档格式不完整。');
  }
  if (state.pending !== null && (!state.pending || !eventById.has(state.pending.eventId) || !Number.isInteger(state.pending.due)
    || state.pending.due <= state.step || state.pending.due > state.step + 3
    || !eventById.get(state.pending.eventId)?.choices.some(choice => choice.text === state.pending!.choice)
    || !stringArray(state.pending.priorFlags) || !validDelta(state.pending.outcome?.effect)
    || !stringArray(state.pending.outcome?.flags) || typeof state.pending.outcome?.text !== 'string'
    || typeof state.pending.outcome?.rumor !== 'boolean')) {
    throw new Error('存档中的未结旧事不完整。');
  }
  return state;
}

export function readRun(storage?: Pick<Storage, 'getItem'>): { state: GameState | null; error: string } {
  try {
    const text = (storage ?? globalThis.localStorage).getItem(saveKey);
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
