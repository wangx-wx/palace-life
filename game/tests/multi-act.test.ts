import { describe, expect, it } from 'vitest';
import { advance, choose, createGame, choiceAffordable, choiceVisible, evaluateChoice } from '../src/core/game';
import { parseSave } from '../src/storage/local';
import { eligibleTalents } from '../src/core/talents';
import { eventById, events, origins } from '../src/data';

const allocation = { CHR: 4, TAL: 4, GUI: 5, VIT: 4, FATE: 4 };

describe('连续人生', () => {
  it('拿到官女子资格仍继续本季以后的宫女生活', () => {
    const run = createGame('清禾', '0', allocation, [1, 2, 3, 5], 42);
    run.currentEventId = 1070;
    run.values.FAV = 10;
    const next = advance(choose(run, 0));
    expect(next.phase).toBe('choice');
    expect(next.step).toBe(2);
    expect(next.flags).toContain('官女子');
  });
  it('16季后18岁交接官女子，第二幕开场按年发俸', () => {
    let run = createGame('清禾', '0', allocation, [1, 2, 3, 5], 42);
    run.currentEventId = 1070;
    run = advance(choose(run, 0));
    for (let step = 2; step <= 16; step++) {
      run.currentEventId = 1040;
      run = advance(choose(run, 0));
    }
    expect(run.act).toBe(2);
    expect(run.age).toBe(18);
    expect(run.rank).toBe('官女子');
    expect(run.route).toBe('consort');
    expect(run.currentEventId).toBe(2009);
    expect(run.values.SIL).toBe(55); // 5两起点＋16季俸银＋8两年俸＋10两家族接济。
  });
  it('年末达到下一档自动升一级，系统日记不占事件且次年按新位分发俸', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 20, turn: 19, step: 3, maxSteps: 27, rank: '答应', route: 'consort', currentEventId: 2009, firstFavorAge: 20 });
    Object.assign(run.values, { FAV: 40, REP: 0, SIL: 100 });
    const next = advance(choose(run, 0));
    expect(next.age).toBe(21);
    expect(next.rank).toBe('常在');
    expect(next.values.SIL).toBe(116);
    expect(next.history.at(-1)).toMatchObject({ source: 'settlement', eventId: null, rankFrom: '答应', rankTo: '常在', age: 21 });
  });
  it('25岁放归先于随机日常，选择留宫永久关闭妃嫔入口', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 24, turn: 23, step: 7, maxSteps: 27, currentEventId: 2001 });
    run.lastSeen[2009] = 17;
    const next = advance(choose(run, 0));
    expect(next.currentEventId).toBe(2043);
    const staying = advance(choose(next, 1));
    expect(staying.route).toBe('service');
    expect(staying.rank).toBe('宫女');
    expect(staying.age).toBe(26);
  });
  it('确认妊娠、保胎、第二意见和生产同年结算，出生与年俸各一次', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, rank: '贵人', route: 'consort', currentEventId: 2036, lastIntimacyAge: 30, firstFavorAge: 28 });
    Object.assign(run.values, { VIT: 8, SIL: 100, FAV: 20 });
    let next = advance(choose(run, 0));
    expect(next.currentEventId).toBe(2037);
    expect(next.age).toBe(30);
    next = advance(choose(next, 2));
    expect(next.currentEventId).toBe(2022);
    next = advance(choose(next, 0));
    expect(next.currentEventId).toBe(2038);
    expect(next.values.SIL).toBe(100);
    next = advance(choose(next, 0));
    expect(next.pregnancy).toBeNull();
    expect(next.children).toHaveLength(1);
    expect(next.children[0]).toMatchObject({ alive: true, royal: true, kinship: 'birth', bornAge: 31 });
    expect(next.age).toBe(31);
    expect(next.values.SIL).toBe(132);
  });
  it('熬得住只消耗两次实际正圣宠收益，侍寝和单纯召见分别记录', () => {
    const run = createGame('清禾', '2', allocation, [21, 1], 42);
    Object.assign(run, { act: 2, age: 21, turn: 19, step: 3, rank: '官女子', route: 'consort', currentEventId: 2034 });
    run.values.CHR = 6;
    const next = choose(run, 1);
    expect(next.values.FAV).toBe(6);
    expect(next.talentUses.favorHalvings).toBe(1);
    expect(next.lastIntimacyAge).toBe(22);
    const declined = choose({ ...run, currentEventId: 2034 }, 0);
    expect(declined.talentUses.favorHalvings).toBe(2);
    expect(declined.lastIntimacyAge).toBeNull();
  });
  it('旧版提前结束的存活日记恢复剩余季度，已结算费用和资格不重放', () => {
    const run = createGame('清禾', '0', allocation, [1, 2, 3, 5], 42);
    run.currentEventId = 1070;
    const result = choose(run, 0);
    const migrated = parseSave(JSON.stringify({ ...result, version: 1, phase: 'finished', currentEventId: null }));
    expect(migrated.phase).toBe('result');
    expect(migrated.act).toBe(1);
    expect(migrated.rank).toBe('宫女');
    const next = advance(migrated);
    expect(next.step).toBe(2);
    expect(next.values.SIL).toBe(result.values.SIL + 2);
    expect(next.history).toHaveLength(1);
    expect(parseSave(JSON.stringify(next))).toEqual(next);
  });
  it('200局跨幕实走：可执行选项、短冷却、跟进与每步存档都有效', () => {
    let reachedThird = 0;
    for (let seed = 1; seed <= 200; seed++) {
      const selected: number[] = [];
      let budget = 4;
      while (budget > 0) {
        const pool = eligibleTalents(selected, budget);
        if (!pool.length) break;
        const talent = pool[(seed + selected.length * 7) % pool.length];
        selected.push(talent.id); budget -= talent.points;
      }
      let run = createGame('跨幕试玩', origins[seed % 4].id, allocation, selected, seed);
      let count = 0;
      while (run.phase === 'choice') {
        const event = eventById.get(run.currentEventId!)!;
        const last = run.lastSeen[event.id];
        if (last !== undefined && event.timing !== 'followup') {
          expect(event.once).toBe(false);
          expect(run.turn - last).toBeGreaterThanOrEqual(event.cooldown ?? 5);
        }
        const options = event.choices.map((choice, index) => ({ choice, index })).filter(({ choice }) => choiceVisible(choice, run) && choiceAffordable(choice, run));
        expect(options.length).toBeGreaterThan(0);
        run = choose(run, options[(seed + count) % options.length].index);
        expect(parseSave(JSON.stringify(run))).toEqual(run);
        run = advance(run);
        expect(parseSave(JSON.stringify(run))).toEqual(run);
        expect(++count).toBeLessThan(100);
      }
      if (run.act === 3) { expect(run.phase).toBe('finished'); expect(run.age).toBeGreaterThanOrEqual(45); expect(run.ending).toBeTruthy(); reachedThird += 1; }
      else expect(run.endReason).toBeTruthy();
    }
    expect(reachedThird).toBeGreaterThan(0);
    expect(events.filter(event => event.act === 2)).toHaveLength(45);
  }, 20_000);
  it('留宫或没有近期侍寝时，陈旧选择页也不能创建妊娠', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, currentEventId: 2036 });
    expect(() => choose(run, 0)).toThrow();
    run.route = 'consort'; run.rank = '官女子'; run.lastIntimacyAge = 28;
    expect(() => choose(run, 0)).toThrow();
  });
  it('主动争取且推荐落实可在零圣宠时封官女子，拒绝者不强制晋升', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 20, turn: 19, step: 3, maxSteps: 27, currentEventId: 2009 });
    run.values.GUI = 10;
    const promoted = advance(choose(run, 1));
    expect(promoted.rank).toBe('官女子');
    expect(promoted.route).toBe('consort');
    expect(promoted.values.FAV).toBe(0);
    run.values.FAV = 50;
    expect(advance(choose(run, 0)).rank).toBe('宫女');
  });
  it('年末不连跳，失宠最多降一级，官女子不回宫女', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, rank: '答应', route: 'consort', currentEventId: 2001, firstFavorAge: 18 });
    Object.assign(run.values, { FAV: 100, REP: 100 });
    expect(advance(choose(run, 0)).rank).toBe('常在');
    run.rank = '贵人'; run.values.FAV = 0; run.demoteCounter = 2;
    expect(advance(choose(run, 0)).rank).toBe('常在');
    run.rank = '官女子';
    expect(advance(choose(run, 0)).rank).toBe('官女子');
  });
  it('狐媚按年度减半衰减，体质为零及负人缘本身不致死', () => {
    const run = createGame('清禾', '2', allocation, [22], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, rank: '贵人', route: 'consort', currentEventId: 2001, firstFavorAge: 18 });
    Object.assign(run.values, { FAV: 20, TAI: 10, VIT: 0, REP: -100 });
    const next = advance(choose(run, 0));
    expect(next.values.FAV).toBe(19.5);
    expect(next.values.TAI).toBe(9);
    expect(next.death).toBeNull();
  });
  it('记仇仅用于已归因的同一NPC检定并消耗，有孕相确实降低生产难度', () => {
    const run = createGame('清禾', '2', allocation, [12, 1, 2], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, currentEventId: 2027 });
    run.talentUses.grudges = ['li_gonggong'];
    const event = eventById.get(2027)!;
    const withGrudge = evaluateChoice(event, event.choices[2], run).value;
    const without = { ...run, talentUses: { ...run.talentUses, grudges: [] } };
    expect(withGrudge - evaluateChoice(event, event.choices[2], without).value).toBe(3);
    run.values.GUI = 10;
    expect(choose(run, 2).talentUses.grudges).not.toContain('li_gonggong');
    const fertility = createGame('清禾', '2', allocation, [23], 42);
    Object.assign(fertility, { act: 2, age: 30 });
    const birth = eventById.get(2038)!;
    expect(evaluateChoice(birth, birth.choices[0], fertility).difficulty).toBeCloseTo(4.9);
  });
  it('终止妊娠不产生孩子，44岁交接后45岁进入第三幕而非终局', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, rank: '贵人', route: 'consort', currentEventId: 2036, lastIntimacyAge: 30 });
    const pregnant = advance(choose(run, 0));
    const ended = advance(choose(pregnant, 1));
    expect(ended.pregnancy).toBeNull();
    expect(ended.children).toHaveLength(0);
    expect(ended.history.some(entry => entry.eventId === 2038)).toBe(false);
    Object.assign(run, { age: 44, turn: 43, step: 27, currentEventId: 2031 });
    const handover = advance(choose(run, 0));
    expect(handover.currentEventId).toBe(2033);
    expect(handover.age).toBe(44);
    const paused = advance(choose(handover, 0));
    expect(paused.phase).toBe('choice');
    expect(paused.currentEventId).toBe(3007);
    expect(paused.age).toBe(45);
    expect(paused.endReason).toBeNull();
  });
  it('明确高风险仍继续且失败后人缘崩溃才难产，命硬只救一次', () => {
    const run = createGame('清禾', '2', allocation, [18, 1], 42);
    Object.assign(run, { act: 2, age: 30, turn: 29, step: 13, maxSteps: 27, rank: '贵人', route: 'consort', currentEventId: 2038,
      pregnancy: { id: 'risk', openedTurn: 29, risk: 'high' }, currentContextId: 'risk' });
    Object.assign(run.values, { VIT: 0, FATE: 0, REP: -22 });
    run.flags.push('did_continue_high_risk');
    const saved = choose(run, 0);
    expect(saved.lifeSaved).toBe(true);
    expect(saved.death).toBeNull();
    run.lifeSaved = true;
    expect(choose(run, 0).death).toBe('难产');
    run.flags = [];
    expect(choose(run, 0).death).toBeNull();
  });
  it('到期的旧处分致死时保留正式终局原因', () => {
    let run = createGame('清禾', '0', allocation, [24], 42);
    run.currentEventId = 1041;
    Object.assign(run.values, { GUI: 0, FATE: 0, REP: -30 });
    run.flags = ['stain_盗窃'];
    run = choose(run, 0);
    for (let i = 0; i < 3; i++) {
      if (run.phase === 'choice') { run.currentEventId = 1040; run = choose(run, 0); }
      run = advance(run);
    }
    expect(run.phase).toBe('finished');
    expect(run.endReason).toBe('被告发');
  });
  it('具体礼数与查账提供太后认可，无子角色也满足嫔位条件', () => {
    let run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 2, age: 20, turn: 19, step: 3, maxSteps: 27, rank: '贵人', route: 'consort', currentEventId: 2010, firstFavorAge: 18 });
    Object.assign(run.values, { TAL: 10, GUI: 10, FAV: 70, SIL: 200 });
    for (const [id, index, age] of [[2005,2,20],[2010,2,21],[2019,1,24],[2005,2,25],[2005,2,30],[2024,1,33],[2030,1,41]]) {
      run.currentEventId = id; run.phase = 'choice';
      run.age = age; run.turn = age - 1; run.step = age - 17;
      run = choose(run, index);
    }
    expect(run.values.TAI).toBe(50);
    expect(run.children).toHaveLength(0);
    expect(advance(run).rank).toBe('嫔');
  });
  it('皮实在第二幕按standing标签减免体魄伤害，不影响非站立类生育伤害', () => {
    const sturdy = createGame('清禾', '2', allocation, [4, 1, 2, 3], 42);
    const plain = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    for (const run of [sturdy, plain]) {
      Object.assign(run, { act: 2, age: 25, turn: 24, step: 8, maxSteps: 27, rank: '贵人', route: 'consort', currentEventId: 2001 });
      run.values.VIT = 2; run.values.FATE = 0;
    }
    expect(choose(sturdy, 1).values.VIT - choose(plain, 1).values.VIT).toBe(1);
    for (const run of [sturdy, plain]) {
      run.currentEventId = 2023;
      run.children = [{ id: 'c1', bornAge: 23, alive: true, kinship: 'birth', royal: true, guardian: 'player', name: '皇嗣', registered: false, adoptedByPlayer: false, relation: 0 }];
      run.values.VIT = 6;
    }
    expect(choose(sturdy, 1).values.VIT - choose(plain, 1).values.VIT).toBe(1);
    for (const run of [sturdy, plain]) {
      run.currentEventId = 2038;
      run.pregnancy = { id: 'p1', openedTurn: 24, risk: 'ordinary' };
      run.values.VIT = 4; run.values.FATE = 0;
    }
    expect(choose(sturdy, 0).history.at(-1)!.delta.VIT).toBe(choose(plain, 0).history.at(-1)!.delta.VIT);
  });
});
