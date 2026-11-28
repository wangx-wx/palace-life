import { describe, expect, it } from 'vitest';
import { advance, choose, createGame, choiceAffordable, choiceVisible } from '../src/core/game';
import { parseSave } from '../src/storage/local';
import type { LateLife } from '../src/core/types';
const lateFixture = (title: LateLife['title'] = 'consort'): LateLife => ({ title, restriction: 'none', regency: 'none', usurpation: 'none', nomineeChildId: null, regencyMandate: false, approvedExit: 'none' });
import { eventById } from '../src/data';

const allocation = { CHR: 4, TAL: 4, GUI: 5, VIT: 4, FATE: 4 };
describe('第三幕与完整人生', () => {
  it('v2早亡日记升级后仍停在真实死因与年龄，不恢复成晚年', () => {
    const run = createGame('清禾', '0', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { currentEventId: 1041, age: 16, turn: 9, step: 9, flags: ['stain_盗窃'] });
    Object.assign(run.values, { GUI: 0, FATE: 0, REP: -40 });
    const dead = advance(choose(run, 0));
    const saved = JSON.parse(JSON.stringify(dead));
    saved.version = 2; saved.annual.salaryPaid = true;
    const restored = parseSave(JSON.stringify(saved));
    expect(restored.version).toBe(3);
    expect(restored.phase).toBe('finished');
    expect(restored.age).toBe(16);
    expect(restored.death).toBe('被告发');
    expect(restored.ending?.kind).toBe('death');
  });
  it('v2的45岁待续存档接入第三幕，首年俸银只发一次', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    const saved = JSON.parse(JSON.stringify(run));
    Object.assign(saved, { version: 2, act: 3, age: 45, step: 1, turn: 44, maxSteps: 12, rank: '宫女', route: 'service', phase: 'interlude', currentEventId: null });
    saved.annual.salaryPaid = false;
    const restored = parseSave(JSON.stringify(saved));
    expect(restored.currentEventId).toBe(3007);
    expect(restored.phase).toBe('choice');
    expect(restored.age).toBe(45);
    expect(restored.values.SIL).toBe(saved.values.SIL + 8);
    expect(parseSave(JSON.stringify(restored))).toEqual(restored);
  });
  it('换朝回合先读结果与交权，不重复发俸，第二年才采用太后待遇', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 3, age: 49, turn: 46, step: 3, maxSteps: 12, route: 'consort', rank: '妃', currentEventId: 3008 });
    run.lateLife = { ...lateFixture(), nomineeChildId: 'c1', regencyMandate: true };
    run.children = [{ id: 'c1', bornAge: 40, name: '皇嗣', alive: true, kinship: 'birth', royal: true, guardian: 'player', registered: true, adoptedByPlayer: false, relation: 0 }];
    run.values.SIL = 100;
    const follow = advance(choose(run, 0));
    expect(follow.age).toBe(49);
    expect(follow.currentEventId).toBe(3009);
    expect(follow.values.SIL).toBe(100);
    expect(follow.npcs.emperor.alive).toBe(false);
    expect(parseSave(JSON.stringify(follow))).toEqual(follow);
    const next = advance(choose(follow, 0));
    expect(next.age).toBe(51);
    expect(next.values.SIL).toBe(500);
    expect(next.lateLife?.title).toBe('empress_dowager');
    expect(next.currentEventId).toBe(3011);
  });
  it('新帝成年先处理交权，跟进完成后仍处理同一两年的主事件', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 3, age: 55, turn: 49, step: 6, maxSteps: 12, route: 'consort', rank: '妃', currentEventId: 3001 });
    run.lateLife = { ...lateFixture(), title: 'empress_dowager', regency: 'active', usurpation: 'military', regencyMandate: true };
    run.succession = { changedAge: 50, heir: { childId: 'c1', name: '皇嗣', bornAge: 40, alive: true, relation: 0 } };
    run.npcs.emperor.alive = false;
    run.children = [{ id: 'c1', bornAge: 40, name: '皇嗣', alive: true, kinship: 'birth', royal: true, guardian: 'player', registered: true, adoptedByPlayer: false, relation: 0 }];
    run.values.SIL = 50;
    const majority = advance(choose(run, 0));
    expect(majority.age).toBe(57);
    expect(majority.currentEventId).toBe(3009);
    expect(majority.values.SIL).toBe(450);
    const kept = advance(choose(majority, 4));
    expect(kept.age).toBe(57);
    expect(kept.values.SIL).toBe(450);
    expect(kept.currentEventId).not.toBe(3009);
    expect(kept.lateLife?.regency).toBe('overreach');
    expect(parseSave(JSON.stringify(kept))).toEqual(kept);
  });
  it('军权失败可致死；命硬只保生，失败后不授军权或再走造势', () => {
    for (const selected of [[1, 2, 3, 5], [18, 1]]) {
      const run = createGame('清禾', '2', allocation, selected, 42);
      Object.assign(run, { act: 3, age: 53, turn: 48, step: 5, maxSteps: 12, route: 'consort', rank: '妃', currentEventId: 3017 });
      run.npcs.emperor.alive = false;
      run.lateLife = { ...lateFixture(), title: 'empress_dowager', regency: 'active', usurpation: 'clan', regencyMandate: true };
      run.succession = { changedAge: 50, heir: { childId: null, name: '新帝', bornAge: 40, alive: true, relation: 0 } };
      Object.assign(run.values, { STA: 7, FATE: 0, SIL: 1000 });
      const ended = advance(choose(run, 1));
      expect(ended.phase).toBe('finished');
      expect(ended.age).toBe(53);
      expect(ended.values.SIL).toBe(850);
      expect(ended.lateLife?.usurpation).toBe('failed');
      expect(ended.eventQueue).toHaveLength(0);
      expect(ended.ending?.kind).toBe(selected.includes(18) ? 'usurpation_failed' : 'death');
      expect(parseSave(JSON.stringify(ended))).toEqual(ended);
    }
  });
  it('67岁隐忍失手当场结算，体质衰老与终止只执行一次', () => {
    const run = createGame('清禾', '2', allocation, [24], 42);
    Object.assign(run, { act: 3, age: 67, turn: 55, step: 12, maxSteps: 12, route: 'service', rank: '宫女', currentEventId: 3004 });
    run.lateLife = lateFixture('service');
    Object.assign(run.values, { GUI: 0, FATE: 0, VIT: 3, SIL: 100, REP: 0 });
    const failed = choose(run, 1);
    expect(failed.pending).toBeNull();
    expect(failed.values.REP).toBe(-3);
    const ended = advance(failed);
    expect(ended.age).toBe(69);
    expect(ended.values.VIT).toBe(2);
    expect(ended.values.SIL).toBe(108);
    expect(ended.ending?.kind).toBe('service_life');
    expect(parseSave(JSON.stringify(ended))).toEqual(ended);
    expect(() => advance(ended)).toThrow();
  });
  it('未违法且幼帝未成年时止步夺权，可以按合法垂帘身份收束', () => {
    const run = createGame('清禾', '0', allocation, [25], 42);
    Object.assign(run, { act: 3, age: 53, turn: 48, step: 5, maxSteps: 12, route: 'consort', rank: '皇后', currentEventId: 3016 });
    run.npcs.emperor.alive = false;
    run.lateLife = { ...lateFixture(), title: 'empress_dowager', regency: 'active', usurpation: 'seeking', regencyMandate: true };
    run.succession = { changedAge: 50, heir: { childId: null, name: '新帝', bornAge: 40, alive: true, relation: 0 } };
    run.eventQueue = [{ eventId: 3017, queuedTurn: run.turn }];
    const ended = advance(choose(run, 2));
    expect(ended.ending?.kind).toBe('regent');
    expect(ended.ending?.title).toBe('垂帘太后');
    expect(ended.age).toBe(53);
    expect(ended.history.some(entry => entry.title === '未兑现的安排' && entry.text.includes('宫门外的兵不听口谕'))).toBe(true);
  });
  it('普通受托晚辈不能册立，诏令正式收养生成一个独立皇家记录', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 3, age: 47, turn: 45, step: 2, maxSteps: 12, rank: '嫔', route: 'consort', currentEventId: 3013, currentContextId: 'ordinary' });
    run.lateLife = lateFixture();
    run.children = [{ id: 'ordinary', name: '受托晚辈', bornAge: 25, alive: true, royal: false, kinship: 'entrusted', guardian: 'player', registered: false, adoptedByPlayer: false, relation: 0 }];
    Object.assign(run.values, { GUI: 9, SIL: 60, TAI: 50 });
    expect(() => choose(run, 1)).toThrow();
    const adopted = choose(run, 2);
    expect(adopted.children).toHaveLength(2);
    expect(adopted.children[0].royal).toBe(false);
    expect(adopted.children[1]).toMatchObject({ bornAge: 40, royal: true, registered: true, adoptedByPlayer: true });
    expect(adopted.lateLife?.title).toBe('consort');
    expect(adopted.lateLife?.nomineeChildId).toBe(adopted.children[1].id);
    expect(parseSave(JSON.stringify(adopted))).toEqual(adopted);
  });
  it('全部旧NPC已死、零银子与低资质，留宫者仍能走完晚年而不复活死人', () => {
    const run = createGame('清禾', '2', allocation, [1, 2, 3, 5], 42);
    Object.assign(run, { act: 3, age: 45, turn: 44, step: 1, maxSteps: 12, route: 'service', rank: '宫女', phase: 'interlude', currentEventId: null });
    Object.assign(run.values, { SIL: 0, VIT: 0, GUI: 0, TAL: 0, FATE: 0, REP: -100 });
    for (const npc of Object.values(run.npcs)) npc.alive = false;
    run.annual.salaryPeriodsPaid = 0;
    let next = parseSave(JSON.stringify(run)), count = 0;
    while (next.phase === 'choice') {
      const event = eventById.get(next.currentEventId!)!;
      const index = event.choices.findIndex(c => choiceVisible(c, next) && choiceAffordable(c, next) && !Object.values(c.cost).some(v => v > 0));
      expect(index).toBeGreaterThanOrEqual(0);
      next = advance(choose(next, index));
      expect(parseSave(JSON.stringify(next))).toEqual(next);
      expect(++count).toBeLessThan(30);
    }
    expect(next.age).toBe(69);
    expect(next.ending?.kind).toBe('service_life');
    expect(Object.values(next.npcs).every(npc => !npc.alive)).toBe(true);
  });
});
