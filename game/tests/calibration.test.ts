import { describe, expect, it } from 'vitest';
import { createGame, choose, advance } from '../src/core/game';

describe('第二幕照护校准', () => {
  it('求诊能恢复已耗尽的体质，第二意见跟进不重复治疗或收费', () => {
    const run = createGame('清禾', '2', { CHR: 4, TAL: 4, GUI: 5, VIT: 4, FATE: 4 }, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, route: 'consort', rank: '官女子', currentEventId: 2007 });
    Object.assign(run.values, { VIT: 0, SIL: 25 });
    const treated = choose(run, 2);
    expect(treated.values.VIT).toBe(4);
    expect(treated.values.SIL).toBe(0);
    const follow = advance(treated);
    expect(follow.currentEventId).toBe(2022);
    const accepted = choose(follow, 0);
    expect(accepted.values.VIT).toBe(4);
    expect(accepted.values.SIL).toBe(0);
  });
  it('额外生产照护让体质尚存的低运角色保住孩子，基础照护仍有风险', () => {
    const run = createGame('清禾', '2', { CHR: 4, TAL: 4, GUI: 5, VIT: 4, FATE: 4 }, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, route: 'consort', rank: '官女子', currentEventId: 2038, pregnancy: { id: 'p', openedTurn: 29, risk: 'ordinary' } });
    Object.assign(run.values, { VIT: 3, FATE: 1, SIL: 25 });
    expect(choose(run, 0).children).toHaveLength(0);
    const extra = choose(run, 1);
    expect(extra.children).toHaveLength(1);
    expect(extra.values.SIL).toBe(0);
    expect(extra.death).toBeNull();
  });
});
