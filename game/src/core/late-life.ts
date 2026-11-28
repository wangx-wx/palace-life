import { act2Rules, eventById } from '../data';
import { ranks, npcIds, type Ending, type GameState, type LateLife, type Outcome } from './types';

export function lateDefaults(state: GameState): LateLife {
  return { title: state.rank === '宫女' ? 'service' : 'consort', restriction: state.flags.includes('cold_palace') ? 'cold_palace' : 'none', regency: 'none', usurpation: 'none', nomineeChildId: null, regencyMandate: false, approvedExit: 'none' };
}

export function heirAge(state: GameState) {
  return state.succession ? Math.max(state.age, state.succession.changedAge) - state.succession.heir.bornAge : null;
}

export function lateTitle(state: GameState) {
  const late = state.lateLife;
  if (!late || late.title === 'consort') return state.rank;
  if (late.title === 'empress_regnant') return '女帝';
  if (late.title === 'empress_dowager') return '太后';
  if (late.title === 'service') return late.approvedExit === 'retire' ? '退养宫女' : '宫女';
  return ranks.indexOf(state.rank) >= 5 ? '太妃' : '先帝嫔御';
}

export function resolveSuccession(state: GameState, changedAge: number) {
  if (state.succession) return;
  state.lateLife ??= lateDefaults(state);
  const late = state.lateLife;
  const child = state.children.find(c => c.id === late.nomineeChildId && c.alive && c.royal && c.registered);
  state.npcs.emperor.alive = false;
  state.succession = { changedAge, heir: child ? { childId: child.id, name: child.name, bornAge: child.bornAge, alive: child.alive, relation: child.relation }
    : { childId: null, name: '新帝', bornAge: changedAge - 20, alive: true, relation: 0 } };
  late.title = state.rank === '宫女' ? 'service' : state.rank === '皇后' || child && (child.kinship === 'birth' || child.adoptedByPlayer) ? 'empress_dowager' : 'dowager_consort';
  late.regencyMandate = late.regencyMandate && late.title === 'empress_dowager' && changedAge - state.succession.heir.bornAge < 16;
  state.history.push({ step: state.step, turn: state.turn, act: 3, age: changedAge, eventId: null, source: 'settlement', title: '新朝名分', choice: '按实际册籍交接', kind: 'free', text: `${state.succession.heir.name}继位，册上为你记作${lateTitle(state)}。${late.regencyMandate ? '辅政期限与授权另有明文，是否接受仍由你决定。' : '这份礼遇不等于摄政权。'}`, flags: [], delta: {} });
  const contextId = `succession:${state.turn}`;
  if (!state.eventQueue.some(q => q.contextId === contextId)) state.eventQueue.push({ eventId: 3009, queuedTurn: state.turn, contextId });
}

export function prepareLateRound(state: GameState) {
  state.lateLife ??= lateDefaults(state);
  if (!state.npcs.emperor.alive && !state.succession) resolveSuccession(state, state.age);
  if (state.succession?.heir.childId) {
    const child = state.children.find(c => c.id === state.succession!.heir.childId)!;
    state.succession.heir.alive = child.alive; state.succession.heir.relation = child.relation;
  }
  if (state.lateLife.regency === 'active' && state.succession?.heir.alive && heirAge(state)! >= 16) {
    const contextId = `majority:${state.succession.heir.childId ?? 'external'}`;
    if (!state.eventQueue.some(q => q.contextId === contextId)) state.eventQueue.push({ eventId: 3009, queuedTurn: state.turn, contextId });
  }
}

export function lateSalary(state: GameState) {
  const late = state.lateLife!;
  if (late.restriction !== 'none' || late.title === 'service') return 8;
  if (late.title === 'empress_dowager') return 200;
  if (late.title === 'dowager_consort') return ranks.indexOf(state.rank) >= 6 ? 80 : state.rank === '嫔' ? 40 : 16;
  return act2Rules.ranks.find(row => row.name === state.rank)!.salary;
}

export function cancelPlans(state: GameState, reason: string, politicalOnly = false) {
  const removed = state.eventQueue.filter(q => !politicalOnly || q.eventId >= 3016 && q.eventId <= 3019);
  state.eventQueue = state.eventQueue.filter(q => !removed.includes(q));
  if (removed.length && !state.death) state.history.push({ step: state.step, turn: state.turn, act: state.act, age: state.age,
    eventId: null, source: 'settlement', title: '未兑现的安排', choice: reason, kind: 'free',
    text: `${removed.map(q => eventById.get(q.eventId)!.title).join('、')}未能继续。${reason}。`, flags: [], delta: {} });
}

export function applyLateAction(state: GameState, action: NonNullable<Outcome['changes']>['lateAction']) {
  const late = state.lateLife!;
  if (action === 'stop_usurpation') {
    if (late.regency === 'active' && !state.flags.some(f => ['did_clan_purge', 'did_seize_troops', 'did_overreach'].includes(f))) {
      late.usurpation = 'withdrawn';
      cancelPlans(state, '你已止步于合法垂帘', true);
      return;
    }
    action = 'withdraw';
  }
  if (action === 'change_dynasty') resolveSuccession(state, state.age + 1);
  if (action === 'nominate' || action === 'adopt_nominate') {
    const child = action === 'adopt_nominate' ? state.children.at(-1) : state.children.find(c => c.id === state.currentContextId);
    if (!child?.alive || !child.royal || !child.registered) throw new Error('册立需要实际存活且登记的皇嗣。');
    late.nomineeChildId = child.id;
    late.regencyMandate = 50 - child.bornAge < 16 && (state.rank === '皇后' || child.kinship === 'birth' || child.adoptedByPlayer);
    state.flags = [...new Set([...state.flags, 'nomination_supported'])];
  }
  if (action === 'promise') {
    const child = state.children.find(c => c.id === state.currentContextId);
    if (child?.alive) child.relation = Math.min(2, child.relation + 1);
    else if (npcIds.includes(state.currentContextId as typeof npcIds[number])) {
      const npc = state.npcs[state.currentContextId as typeof npcIds[number]];
      if (npc.alive) npc.relation = Math.min(2, npc.relation + 1);
    }
  }
  if (action === 'withdraw') {
    late.usurpation = 'withdrawn'; late.regency = 'returned';
    if (state.flags.some(f => ['did_clan_purge', 'did_seize_troops', 'did_overreach'].includes(f))) late.restriction = 'detained';
    cancelPlans(state, '你已撤回夺权安排', true);
  }
  if (action === 'retire') late.approvedExit = 'retire';
  if (action === 'monastic') late.approvedExit = 'monastic';
}

export function lifeEnding(state: GameState): Ending {
  const late = state.lateLife; let kind = 'service_life', title = '宫女晚年';
  const support = [...state.history].reverse().find(entry => entry.eventId === 3014 && entry.choiceId === 'support');
  const supportingChild = state.children.find(c => c.id === support?.contextId && c.alive);
  if (state.death) return { kind: 'death', title: state.death, cause: state.death, age: state.age };
  if (state.route === 'left') return { kind: 'leave_palace', title: '出宫归家', age: state.age };
  if (late?.usurpation === 'failed' || late?.restriction === 'detained' && state.flags.some(f => ['did_clan_purge', 'did_seize_troops'].includes(f))) { kind = 'usurpation_failed'; title = '夺权止于幽禁'; }
  else if (late?.approvedExit === 'monastic') { kind = 'monastic'; title = '出家'; }
  else if (late?.title === 'empress_regnant') { kind = 'empress_regnant'; title = '女帝（野史）'; }
  else if (late?.restriction !== undefined && late.restriction !== 'none') { kind = 'confined'; title = late.restriction === 'cold_palace' ? '冷宫晚年' : '受限晚年'; }
  else if (late?.regency === 'active' || late?.regency === 'overreach') { kind = 'regent'; title = late.regency === 'active' && heirAge(state)! < 16 ? '垂帘太后' : '独揽未称帝'; }
  else if (late?.title === 'empress_dowager') { kind = 'dowager_retired'; title = '太后晚年安居'; }
  else if (state.rank !== '宫女' && state.flags.includes('child_support_fulfilled') && supportingChild) { kind = 'child_support'; title = supportingChild.kinship === 'birth' || supportingChild.adoptedByPlayer ? '有子奉养' : '晚辈奉养'; }
  else if (late?.title === 'dowager_consort') { kind = 'dowager_consort'; title = `${lateTitle(state)}晚年`; }
  else if (state.rank !== '宫女') { kind = 'consort_life'; title = `${state.rank}晚年`; }
  else if (late?.approvedExit === 'retire') { kind = 'service_retired'; title = '留宫退养'; }
  const entry = [...state.history].reverse().find(row => row.eventId === 3015);
  return { kind, title, age: state.age, ...(entry ? { beneficiary: entry.choiceId === 'records' ? 'next_steward' : entry.choiceId === 'self' ? 'self' : entry.contextId ?? 'self' } : {}) };
}

export function finishLife(state: GameState) {
  const ending = state.death ? lifeEnding(state) : state.ending ?? lifeEnding(state);
  state.ending = ending;
  state.endReason = state.death ?? ending.title;
  if (ending.kind === 'leave_palace') state.endReason = 'leave_palace';
  cancelPlans(state, '这段日记在此收束');
  state.phase = 'finished'; state.currentEventId = null; state.eventQueue = []; state.pending = null;
  return state;
}
