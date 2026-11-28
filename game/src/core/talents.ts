import { talents, talentById, npcs } from '../data';
import type { Choice, GameEvent, GameState, Outcome, Values } from './types';

export function hasTalent(state: GameState, name: string): boolean {
  return state.talents.some(id => talentById.get(id)?.name === name);
}

export function eligibleTalents(selected: number[], remaining: number) {
  const chosen = selected.map(id => talentById.get(id)!);
  return talents.filter(talent => talent.available && talent.points <= remaining && !selected.includes(talent.id)
    && chosen.every(other => !other.exclude.includes(talent.name) && !talent.exclude.includes(other.name)));
}

export function startingEffects(ids: number[]): Partial<Values> {
  const result: Partial<Values> = {};
  const effects: Record<string, Partial<Values>> = {
    天生丽质: { CHR: 1 }, 过目成诵: { TAL: 1 }, 心思细: { GUI: 1 }, 皮实: { VIT: 1 },
    有福人: { FATE: 1 }, 手巧: { TAL: 1 }, 老实: { REP: 15, GUI: -1 },
    学业好: { TAL: 1 }, 嘴笨心实: { REP: 10 }, 洞察: { GUI: -1 }, 过耳不忘: { REP: -5 },
    冷心: { REP: -15 }, 借势: { STA: 2 }, 野心: { REP: -20 }, 记仇: { REP: -10 }, 狐媚: { REP: -10 },
  };
  for (const id of ids) {
    const effect = effects[talentById.get(id)!.name] ?? {};
    for (const [key, value] of Object.entries(effect)) {
      const field = key as keyof Values;
      result[field] = (result[field] ?? 0) + value;
    }
  }
  return result;
}

export function checkModifiers(state: GameState, event: GameEvent, choice: Choice): { value: number; difficulty: number } {
  let value = 0;
  let difficulty = 0;
  const attr = choice.check?.attr;
  if (state.act > 1) {
    const tags = new Set([...(event.tags ?? []), ...(choice.tags ?? [])]);
    const target = choice.targetNpc ?? event.targetNpc;
    const guile = target ? npcs.find(npc => npc.id === target)!.guile : 5;
    if (hasTalent(state, '天生丽质') && tags.has('audience') && attr === 'CHR') value += 1;
    if (hasTalent(state, '过目成诵') && tags.has('literacy')) value += 1;
    if (hasTalent(state, '手巧') && tags.has('needlework')) difficulty -= 1;
    if (hasTalent(state, '嘴甜') && tags.has('speech') && (tags.has('duty') || tags.has('social')) && guile < 7) value += 2;
    if (hasTalent(state, '嘴笨心实') && tags.has('speech')) value -= 2;
    if (hasTalent(state, '老实') && tags.has('deception')) value -= 1;
    if (hasTalent(state, '谨言慎行') && tags.has('punishment') && tags.has('speech')) value += 2;
    if (hasTalent(state, '谨言慎行') && tags.has('audience') && attr === 'CHR') value -= 1;
    if (hasTalent(state, '学业好') && tags.has('audience')) value -= 1;
    if (hasTalent(state, '会攒钱') && tags.has('trade_illicit')) difficulty += 1;
    if (hasTalent(state, '冷心') && ['scheme', 'investigation', 'extortion'].some(tag => tags.has(tag))) value += 3;
    if (hasTalent(state, '冷心') && tags.has('social')) value -= 2;
    if (hasTalent(state, '野心') && tags.has('punishment')) difficulty += 1;
    if (hasTalent(state, '有孕相') && tags.has('childbirth')) difficulty -= 2;
    if (hasTalent(state, '记仇') && target && state.talentUses.grudges.includes(target)) value += 3;
    return { value, difficulty };
  }
  const speech = attr === 'GUI' && !choice.text.includes('反咬') && !choice.text.includes('栽赃');
  const scheme = /反咬|栽赃|追查|更多/.test(choice.text);
  const npcGuile = [1014, 1021, 1031, 1060].includes(event.id) ? 8 : 5;
  if (hasTalent(state, '天生丽质') && event.module === 'encounter' && attr === 'CHR') value += 1;
  if (hasTalent(state, '过目成诵') && event.id === 1060 && attr === 'GUI') value += 1;
  if (hasTalent(state, '手巧') && event.id === 1005 && attr === 'TAL') difficulty -= 1;
  if (hasTalent(state, '嘴甜') && ['favor', 'duty'].includes(event.module) && speech && npcGuile < 7) value += 2;
  if (hasTalent(state, '老实') && event.id === 1030) value -= 1;
  if (hasTalent(state, '谨言慎行') && event.module === 'punish' && speech) value += 2;
  if (hasTalent(state, '谨言慎行') && event.module === 'encounter' && attr === 'CHR') value -= 1;
  if (hasTalent(state, '会攒钱') && event.id === 1041) difficulty += 1;
  if (hasTalent(state, '学业好') && event.module === 'encounter') value -= 1;
  if (hasTalent(state, '嘴笨心实') && speech) value -= 2;
  if (hasTalent(state, '冷心') && scheme) value += 3;
  if (hasTalent(state, '冷心') && event.module === 'favor') value -= 2;
  if (hasTalent(state, '野心') && event.module === 'punish') difficulty += 1;
  if (event.id === 1010 && state.flags.includes('owe_gugu')) value += 3;
  return { value, difficulty };
}

export function adjustOutcome(state: GameState, event: GameEvent, outcome: Outcome, choice?: Choice): Outcome {
  const adjusted = structuredClone(outcome);
  const tags = new Set([...(event.tags ?? []), ...(choice?.tags ?? [])]);
  if (adjusted.effect.VIT && adjusted.effect.VIT < 0) {
    if (hasTalent(state, '皮糙肉厚')) adjusted.effect.VIT = Math.ceil(adjusted.effect.VIT / 2);
    else if (hasTalent(state, '皮实') && (state.act === 1 ? [1001, 1010].includes(event.id) : tags.has('standing'))) adjusted.effect.VIT += 1;
  }
  if (hasTalent(state, '皮糙肉厚') && (adjusted.effect.CHR ?? 0) > 0) adjusted.effect.CHR = adjusted.effect.CHR! - 1;
  if (hasTalent(state, '过耳不忘') && (event.module === 'eavesdrop' || tags.has('eavesdrop'))) {
    adjusted.flags.push(`know_听过_${event.id}`);
  }
  return adjusted;
}
