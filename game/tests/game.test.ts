import { describe, expect, it } from 'vitest';
import { advance, choose, choiceAffordable, choiceVisible, clamp, createGame, evaluateChoice, resolve, roundEven } from '../src/core/game';
import { eligibleTalents } from '../src/core/talents';
import { events, eventById, origins, rules, talents, validateContent } from '../src/data';
import { parseSave, readRun, writeRun } from '../src/storage/local';
import type { GameState } from '../src/core/types';

const allocation = { CHR: 4, TAL: 4, GUI: 5, VIT: 4, FATE: 4 };
function state(eventId = 1040, selected = [1, 2, 3, 5]) {
  const run = createGame('清禾', '0', allocation, selected, 42);
  run.currentEventId = eventId;
  return run;
}
function at(run: GameState, eventId: number, step = run.step) {
  return { ...structuredClone(run), currentEventId: eventId, phase: 'choice' as const, step, turn: step, age: 14 + (step - 1) / 4 };
}

describe('规则与创建', () => {
  it('所有内容与致命表引用有效', () => expect(validateContent()).toBeUndefined());
  it('四档边界精确，运只能将未成功检定缓冲为惨胜', () => {
    expect(resolve(10, 7, 0)).toBe('great');
    expect(resolve(9.99, 7, 10)).toBe('success');
    expect(resolve(7, 7, 0)).toBe('success');
    expect(resolve(6.99, 7, 0)).toBe('failure');
    expect(resolve(4.5, 7, 5)).toBe('partial');
    expect(resolve(4.49, 7, 5)).toBe('failure');
    const run = state(1010);
    run.values.VIT = 4;
    run.values.FATE = 0;
    const event = eventById.get(1010)!;
    expect(evaluateChoice(event, event.choices[0], run).kind).toBe('failure');
    run.values.FATE = 10;
    expect(evaluateChoice(event, event.choices[0], run).kind).toBe('partial');
  });
  it('21点默认可调、每项创建上限8、四点天赋预算与互斥', () => {
    expect(state().allocationPoints).toBe(21);
    expect(() => createGame('', '0', { ...allocation, GUI: 6 }, [1, 2, 3, 5], 1)).toThrow();
    expect(createGame('', '0', { ...allocation, GUI: 6 }, [1, 2, 3, 5], 1, 22).allocationPoints).toBe(22);
    expect(() => createGame('', '0', { ...allocation, GUI: 9 }, [1, 2, 3, 5], 1, 25)).toThrow();
    for (const selected of [[1], [1, 1, 2, 3], [18, 24], [4, 11, 1], [12, 10, 1]]) {
      expect(() => createGame('', '0', allocation, selected, 1)).toThrow();
    }
    expect(eligibleTalents([8], 3).some(talent => talent.name === '冷心')).toBe(false);
    expect(state(1040, [21, 1]).maxSteps).toBe(20);
  });
  it('属性归零不致死，人缘保留负数并按半数取偶缩放', () => {
    expect(clamp('REP', -150)).toBe(-100);
    expect(clamp('REP', 150)).toBe(100);
    expect(clamp('VIT', -3)).toBe(0);
    expect([-10.5, -3.5, 3.5, 10.5].map(roundEven)).toEqual([-10, -4, 4, 10]);
    const run = state(1013);
    run.values.VIT = 0;
    run.values.REP = -100;
    expect(choose(run, 0).death).toBeNull();
  });
});

describe('致命门槛与保命', () => {
  for (const rule of rules.deathRules) {
    it(`${rule.event}：必须已有前科、本次失败受罚且人缘过门槛`, () => {
      const run = state(rule.event, [10, 11]);
      const event = eventById.get(rule.event)!;
      const index = event.choices.findIndex(choice => choice.text === rule.choice);
      const choice = event.choices[index];
      run.values.REP = rule.threshold;
      run.values.FATE = 0;
      run.values.GUI = rule.event === 1011 ? 7 : 0;
      expect(evaluateChoice(event, choice, run).kind).toBe('failure');
      const first = choose(run, index);
      expect(first.death).toBeNull();
      expect(first.flags).toContain(rule.priorFlag);
      expect(choose(at(first, rule.event, 6), index).death).toBe(rule.cause);
      run.flags.push(rule.priorFlag);
      run.values.REP = 0;
      expect(choose(run, index).death).toBeNull();
      run.values.REP = -100;
      run.values[choice.check!.attr] = 10;
      expect(choose(run, index).death).toBeNull();
      run.values.FATE = 10;
      run.values[choice.check!.attr] = Math.ceil(choice.check!.difficulty * rules.difficultyScale - rules.valueBase) - 1;
      expect(evaluateChoice(event, choice, run).kind).toBe('partial');
      expect(choose(run, index).death).toBeNull();
    });
  }
  it('不干倒卖也不死；命硬只救一次，日记显示实际惨胜和加重代价', () => {
    const run = state(1041, [18, 1]);
    run.values.GUI = 0;
    run.values.FATE = 0;
    run.values.REP = -40;
    run.flags = ['stain_盗窃'];
    expect(choose(run, 1).death).toBeNull();
    const saved = choose(run, 0);
    expect(saved.death).toBeNull();
    expect(saved.lifeSaved).toBe(true);
    expect(saved.history.at(-1)?.kind).toBe('partial');
    expect(saved.history.at(-1)?.flags).toContain('命硬救回');
    expect(saved.values.REP).toBe(-61);
    expect(saved.values.VIT).toBe(0);
    expect(choose(at(saved, 1041, 6), 0).death).toBe('被告发');
  });
});

describe('费用、月例、流言与存档', () => {
  it('月例每季一次；购物只扣一次，结算后重复点击被拒绝且原状态不变', () => {
    const run = state();
    const silver = run.values.SIL;
    const result = choose(run, 1);
    expect(run.values.SIL).toBe(silver);
    expect(result.values.SIL).toBe(silver - 1);
    expect(() => choose(result, 1)).toThrow();
    expect(advance(result).values.SIL).toBe(silver + 1);
    const saver = state(1040, [13, 10]);
    expect(saver.values.SIL).toBe(origins[0].silver + 3);
    expect(advance(choose(saver, 0)).values.SIL).toBe(saver.values.SIL + 3);
    const poor = state(1025);
    poor.values.SIL = 2;
    expect(() => choose(poor, 0)).toThrow();
    poor.values.SIL = 3;
    poor.values.GUI = 0;
    poor.values.FATE = 0;
    expect(choose(poor, 0).values.SIL).toBe(0);
  });
  it('两个流言来源共用三个不同标记，集齐后不再抽到', () => {
    let run = state(1022);
    run.values.FATE = 10;
    run.values.GUI = 10;
    run.values.SIL = 20;
    for (const id of [1022, 1025, 1022, 1025]) run = choose(at(run, id), 0);
    expect(run.rumors).toEqual(['rumor_1', 'rumor_2', 'rumor_3']);
    for (let i = 0; i < 50; i++) {
      const next = advance(choose(at(run, 1040), 0));
      expect([1022, 1025]).not.toContain(next.currentEventId);
      run.rng = next.rng;
    }
  });
  it('洞察只降低隐藏门槛，仍然检查费用', () => {
    const run = state(1010, [16, 1]);
    run.values.GUI = 7;
    expect(choiceVisible(eventById.get(1010)!.choices[2], run)).toBe(true);
    run.talents = [10, 11];
    expect(choiceVisible(eventById.get(1010)!.choices[2], run)).toBe(false);
    expect(choiceAffordable(eventById.get(1010)!.choices[1], run)).toBe(false);
  });
  it('选择页、结果页、延期处分都能恢复；损坏存档给出可重开状态', () => {
    for (const run of [state(), choose(state(), 2), choose(Object.assign(state(1014, [24]), { values: { ...state().values, GUI: 0, FATE: 0 } }), 1)]) {
      expect(parseSave(JSON.stringify(run))).toEqual(run);
    }
    let stored = '';
    const storage = { getItem: () => stored, setItem: (_key: string, value: string) => { stored = value; } };
    expect(writeRun(state(), storage)).toBe(true);
    expect(readRun(storage).state).toEqual(state());
    const valid = state();
    for (const patch of [{ pending: {} }, { pending: false }, { pending: undefined }, { history: [null] }, { lifeSaved: 1 }, { rumors: ['rumor_1', 'rumor_1'] }, { values: { REP: null } }, { currentEventId: 9999 }]) {
      stored = JSON.stringify({ ...valid, ...patch });
      expect(readRun(storage).state).toBeNull();
      expect(readRun(storage).error).toBeTruthy();
    }
    expect(writeRun(valid, { setItem: () => { throw new Error('quota'); } })).toBe(false);
  });
});

describe('隐忍', () => {
  function failed() {
    const run = state(1014, [24]);
    run.values.GUI = 0;
    run.values.FATE = 0;
    run.values.REP = 0;
    run.values.VIT = 10;
    return choose(run, 1);
  }
  it('当时留下前科，资源损失三季后结算', () => {
    let run = failed();
    expect(run.pending?.dueTurn).toBe(4);
    expect(run.flags).toContain('被杖责');
    expect(run.values.REP).toBe(0);
    expect(run.values.VIT).toBe(10);
    for (let step = 1; step <= 3; step++) run = advance(choose(at(run, 1040, step), 0));
    expect(run.pending).toBeNull();
    expect(run.values.REP).toBe(-7);
    expect(run.values.VIT).toBe(6);
    expect(run.history.at(-1)?.title).toBe('迟来的处分');
  });
  it('再失手同时结旧账，日记不重复计入旧损失', () => {
    const run = choose(at(failed(), 1012, 2), 1);
    expect(run.pending).toBeNull();
    expect(run.values.REP).toBe(-14);
    expect(run.history.at(-2)?.delta.REP).toBe(-7);
    expect(run.history.at(-1)?.delta.REP).toBe(-7);
    expect(run.values.VIT).toBe(4);
  });
  it('旧处分致死时，当前事件不再发奖或记本次处罚标记', () => {
    let run = state(1041, [24]);
    run.values.GUI = 0;
    run.values.FATE = 0;
    run.values.REP = -30;
    run.flags = ['stain_盗窃'];
    run = choose(run, 0);
    const silver = run.values.SIL;
    run = choose(at(run, 1012, 2), 1);
    expect(run.death).toBe('被告发');
    expect(run.values.SIL).toBe(silver + 30);
    expect(run.history.at(-1)?.flags).toEqual([]);
    expect(run.history.at(-1)?.delta).toEqual({});
    expect(run.history.at(-1)?.text).toContain('没能再继续');
  });
  it('到幕末清算未到期的旧账', () => {
    const run = failed();
    run.step = 16;
    run.pending!.dueTurn = 19;
    run.turn = 16; run.age = 17.75;
    const finished = advance(run);
    expect(finished.act).toBe(2);
    expect(finished.phase).toBe('choice');
    expect(finished.pending).toBeNull();
    expect(finished.values.REP).toBe(-7);
  });
});

it('200局多出身、多天赋自动全流程：种子可复现、无空池、冷却及once正确、每步可存档', () => {
  function play(seed: number) {
    const selected: number[] = [];
    let budget = 4;
    while (budget > 0) {
      const pool = eligibleTalents(selected, budget);
      if (!pool.length) break;
      const talent = pool[(seed + selected.length * 7) % pool.length];
      selected.push(talent.id);
      budget -= talent.points;
    }
    let run = createGame('自动试玩', origins[seed % origins.length].id, allocation, selected, seed);
    let count = 0;
    while (run.phase !== 'finished' && run.act === 1) {
      const event = eventById.get(run.currentEventId!)!;
      const last = run.lastSeen[event.id];
      if (last !== undefined) {
        expect(event.once).toBe(false);
        expect(run.step - last).toBeGreaterThanOrEqual(5);
      }
      const options = event.choices.map((choice, index) => ({ choice, index })).filter(({ choice }) => choiceVisible(choice, run) && choiceAffordable(choice, run));
      expect(options.length).toBeGreaterThan(0);
      run = choose(run, options[(seed + count) % options.length].index);
      expect(parseSave(JSON.stringify(run))).toEqual(run);
      run = advance(run);
      expect(parseSave(JSON.stringify(run))).toEqual(run);
      expect(++count).toBeLessThanOrEqual(20);
    }
    return run;
  }
  for (let seed = 1; seed <= 200; seed++) play(seed);
  expect(play(100)).toEqual(play(100));
  expect(events.filter(event => (event.act ?? 1) === 1)).toHaveLength(26);
  expect(talents.filter(talent => talent.available)).toHaveLength(25);
});
