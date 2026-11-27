import rawEvents from '../../content/events.json';
import rawOrigins from '../../content/origins.json';
import rawTalents from '../../content/talents.json';
import rulesData from '../../content/rules.json';
import type { GameEvent, Origin, Talent, Condition, Key, Outcome } from '../core/types';

export const events = rawEvents as GameEvent[];
export const origins = rawOrigins as Origin[];
export const talents = rawTalents as Talent[];
export const rules = rulesData;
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
  };
  const outcome = (value: Outcome, source: string) => {
    validateValues(value.effect, source);
    if (!Array.isArray(value.flags) || !value.flags.every(flag => typeof flag === 'string')) throw new Error(`${source}标记无效`);
    if (typeof value.text !== 'string') throw new Error(`${source}缺少结果文案`);
  };
  for (const event of events) {
    if (!event.text || !event.title || event.weight <= 0 || !event.choices.length) throw new Error(`事件${event.id}不完整`);
    condition(event.condition, `事件${event.id}`);
    for (const choice of event.choices) {
      validateValues(choice.cost, `事件${event.id}费用`);
      if (Object.values(choice.cost).some(value => value < 0)) throw new Error(`事件${event.id}费用不能为负`);
      validateValues(choice.require, `事件${event.id}门槛`);
      if (choice.check && (!keys.has(choice.check.attr) || choice.check.difficulty <= 0)) throw new Error(`事件${event.id}检定无效`);
      outcome(choice.success, `事件${event.id}成功`);
      outcome(choice.partial, `事件${event.id}惨胜`);
      outcome(choice.failure, `事件${event.id}失败`);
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
}
