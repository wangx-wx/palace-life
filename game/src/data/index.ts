import rawEvents from '../../content/events.json';
import rawOrigins from '../../content/origins.json';
import rawTalents from '../../content/talents.json';
import rulesData from '../../content/rules.json';
import act2Events from '../../content/act2-events.json';
import act2RulesData from '../../content/act2-rules.json';
import act3Events from '../../content/act3-events.json';
import npcsData from '../../content/npcs.json';
import type { GameEvent, Origin, Talent, Condition, Key, Outcome } from '../core/types';
import { npcIds, ranks } from '../core/types';

export const events = [...rawEvents, ...act2Events, ...act3Events] as GameEvent[];
export const origins = rawOrigins as Origin[];
export const talents = rawTalents as Talent[];
export const rules = rulesData;
export const act2Rules = act2RulesData;
export const npcs = npcsData;
export const eventById = new Map(events.map(event => [event.id, event]));
export const talentById = new Map(talents.map(talent => [talent.id, talent]));
const keys = new Set<Key>(['CHR', 'TAL', 'GUI', 'VIT', 'FATE', 'STA', 'REP', 'SIL', 'FAV', 'TAI']);

export function validateContent(): void {
  for (const [name, table] of [['事件', events], ['出身', origins], ['性情', talents]] as const) {
    if (new Set(table.map(row => row.id)).size !== table.length) throw new Error(`${name}编号重复`);
  }
  const validateValues = (values: object, source: string) => {
    for (const [key, value] of Object.entries(values)) {
      if (!keys.has(key as Key) || !Number.isFinite(value)) throw new Error(`${source}属性无效：${key}`);
    }
  };
  const condition = (value: Condition, source: string) => {
    validateValues(value.min ?? {}, source);
    validateValues(value.max ?? {}, source);
    value.seenAny?.forEach(id => { if (!eventById.has(id)) throw new Error(`${source}引用不存在的事件${id}`); });
    value.any?.forEach(child => condition(child, source));
    value.all?.forEach(child => condition(child, source));
    for (const age of [value.minAge, value.maxAge, value.minStep, value.maxStep]) if (age !== undefined && (!Number.isFinite(age) || age < 0)) throw new Error(`${source}时间条件无效`);
    for (const id of [...(value.npcAlive ?? []), ...(value.npcDead ?? [])]) if (!npcIds.includes(id)) throw new Error(`${source}人物不存在`);
    for (const rank of value.ranks ?? []) if (!ranks.includes(rank)) throw new Error(`${source}位分不存在`);
    for (const origin of value.origins ?? []) if (!origins.some(row => row.id === origin)) throw new Error(`${source}出身不存在`);
  };
  const outcome = (value: Outcome, source: string) => {
    validateValues(value.effect, source);
    if (!Array.isArray(value.flags) || !value.flags.every(flag => typeof flag === 'string')) throw new Error(`${source}标记无效`);
    if (typeof value.text !== 'string') throw new Error(`${source}缺少结果文案`);
    for (const id of value.enqueue ?? []) if (eventById.get(id)?.timing !== 'followup') throw new Error(`${source}后续事件${id}不是同年跟进`);
    for (const npc of value.changes?.npcs ?? []) if (!npcIds.includes(npc.id) || npc.alive === true) throw new Error(`${source}人物变化无效`);
    if (value.harmedBy && !npcIds.includes(value.harmedBy)) throw new Error(`${source}构陷来源无效`);
    if (value.changes?.rank && !ranks.includes(value.changes.rank)) throw new Error(`${source}位分变化无效`);
    if (value.end?.condition) condition(value.end.condition, source);
  };
  for (const event of events) {
    if (!event.text || !event.title || event.weight <= 0 || !event.choices.length) throw new Error(`事件${event.id}不完整`);
    condition(event.condition, `事件${event.id}`);
    if (event.cooldown !== undefined && (!Number.isInteger(event.cooldown) || event.cooldown < 1)) throw new Error(`事件${event.id}冷却无效`);
    if ((event.priority ?? 0) > 0 && !event.choices.some(choice => !Object.values(choice.cost).some(cost => cost > 0))) throw new Error(`关键事件${event.id}缺少免费出口`);
    event.variants?.forEach(variant => condition(variant.condition, `事件${event.id}变体`));
    for (const choice of event.choices) {
      validateValues(choice.cost, `事件${event.id}费用`);
      if (Object.values(choice.cost).some(value => value < 0)) throw new Error(`事件${event.id}费用不能为负`);
      validateValues(choice.require, `事件${event.id}门槛`);
      condition(choice.condition ?? {}, `事件${event.id}选项`);
      if (choice.targetNpc && !npcIds.includes(choice.targetNpc)) throw new Error(`事件${event.id}目标人物不存在`);
      if (choice.check && (!keys.has(choice.check.attr) || choice.check.difficulty <= 0)) throw new Error(`事件${event.id}检定无效`);
      outcome(choice.success, `事件${event.id}成功`);
      outcome(choice.partial, `事件${event.id}惨胜`);
      outcome(choice.failure, `事件${event.id}失败`);
      if (choice.great) outcome(choice.great, `事件${event.id}大成功`);
    }
  }
  for (const talent of talents) for (const name of talent.exclude) {
    if (!talents.some(other => other.name === name)) throw new Error(`性情${talent.name}互斥引用不存在`);
  }
  for (const rule of rules.deathRules) {
    const event = eventById.get(rule.event);
    if (!event?.choices.some(choice => choice.text === rule.choice && choice.failure.flags.includes(rule.punishmentFlag))) {
      throw new Error(`致命表${rule.event}与事件选项不一致`);
    }
  }
  if (act2Rules.ranks.length !== ranks.length || act2Rules.ranks.some((row, index) => row.name !== ranks[index] || row.salary < 0)) throw new Error('年度位分规则顺序或俸银无效');
  const follow = (id: number, path: number[]) => {
    if (path.includes(id) || path.length > 3) throw new Error(`同年剧情链循环或过长：${[...path, id].join('→')}`);
    for (const choice of eventById.get(id)!.choices) for (const result of [choice.success, choice.partial, choice.failure, choice.great]) {
      for (const next of result?.enqueue ?? []) follow(next, [...path, id]);
    }
  };
  for (const event of events.filter(event => (event.act ?? 1) > 1)) follow(event.id, []);
}
