import { events, eventById, origins, talentById, rules, act2Rules } from '../data';
import { attributes, npcIds, ranks, type Attribute, type Choice, type Condition, type GameEvent, type GameState, type Key, type Outcome, type OutcomeKind, type Values } from './types';
import { adjustOutcome, checkModifiers, eligibleTalents, hasTalent, startingEffects } from './talents';
import { finishLife, lifeEnding, prepareLateRound, lateDefaults, lateSalary, lateTitle, heirAge, applyLateAction, cancelPlans } from './late-life';

export function random(state: { rng: number }): number {
  state.rng = (Math.imul(1664525, state.rng) + 1013904223) >>> 0;
  return state.rng / 4294967296;
}

export function roundEven(value: number): number {
  const floor = Math.floor(value);
  return value - floor === 0.5 ? floor + Math.abs(floor % 2) : Math.round(value);
}

export function clamp(key: Key, value: number): number {
  if (key === 'REP') return Math.max(rules.reputationMin, Math.min(rules.reputationMax, value));
  if (key === 'SIL') return Math.max(0, value);
  if (key === 'FAV' || key === 'TAI') return Math.max(0, Math.min(100, value));
  return Math.max(0, Math.min(key === 'STA' ? 9 : rules.attributeCap, value));
}

export function initialNpcs(flags: string[] = []): GameState['npcs'] {
  return Object.fromEntries(npcIds.map(id => [id, { alive: true, relation: flags.includes(`enemy_${id}`) ? -1
    : id === 'cuier' ? flags.includes('ally_cuier') ? 1 : flags.includes('cuier_失望') ? -1 : 0
    : id === 'gugu' && flags.includes('owe_gugu') ? 1 : 0 }])) as GameState['npcs'];
}

export function conditionMatches(condition: Condition, state: GameState): boolean {
  const aliveChildren = state.children.filter(child => child.alive);
  const pregnancy = condition.pregnancy;
  const recent = state.lastIntimacyAge !== null && state.age >= state.lastIntimacyAge && state.age - state.lastIntimacyAge < 1;
  const eligible = state.route === 'consort' && state.age < act2Rules.fertilityMaxAge && !state.pregnancy && recent;
  const grace = state.firstFavorAge !== null && state.age < state.firstFavorAge + act2Rules.favorGraceYears;
  const late = state.lateLife;
  const heir = state.succession?.heir;
  const contextChild = state.children.find(c => c.id === state.currentContextId);
  const recipient = !!contextChild?.alive || npcIds.includes(state.currentContextId as typeof npcIds[number]) && state.npcs[state.currentContextId as typeof npcIds[number]].alive
    || state.currentContextId === 'outside' && state.flags.some(f => ['顾家', 'did_late_reply', 'did_late_support', 'did_family_plea'].includes(f));
  return Object.entries(condition.min ?? {}).every(([key, value]) => state.values[key as Key] >= value)
    && Object.entries(condition.max ?? {}).every(([key, value]) => state.values[key as Key] <= value)
    && (condition.minStep === undefined || state.step >= condition.minStep)
    && (condition.maxStep === undefined || state.step <= condition.maxStep)
    && (condition.minAge === undefined || state.age >= condition.minAge)
    && (condition.maxAge === undefined || state.age < condition.maxAge)
    && (!condition.act || condition.act.includes(state.act))
    && (!condition.ranks || condition.ranks.includes(state.rank))
    && (!condition.routes || condition.routes.includes(state.route))
    && (!condition.origins || condition.origins.includes(state.originId))
    && (condition.requireFlags ?? []).every(flag => state.flags.includes(flag))
    && (condition.excludeFlags ?? []).every(flag => !state.flags.includes(flag))
    && (condition.npcAlive ?? []).every(id => state.npcs[id].alive)
    && (condition.npcDead ?? []).every(id => !state.npcs[id].alive)
    && (!pregnancy || (pregnancy === 'none' ? !state.pregnancy : pregnancy === 'eligible' ? eligible : pregnancy === 'highRisk' ? state.pregnancy?.risk === 'high' : !!state.pregnancy))
    && (!condition.favorState || (condition.favorState === 'never' ? state.firstFavorAge === null : condition.favorState === 'grace' ? grace : state.firstFavorAge !== null && !grace && state.demoteCounter >= 2))
    && (!condition.child || aliveChildren.some(child => condition.child === 'anyAlive' || (condition.child === 'royalAlive' ? child.royal : condition.child === 'birthAlive' ? child.kinship === 'birth' : child.kinship === 'entrusted')))
    && (!condition.talents || condition.talents.some(id => state.talents.includes(id)))
    && (!condition.lateTitles || !!late && condition.lateTitles.includes(late.title))
    && (!condition.restrictions || !!late && condition.restrictions.includes(late.restriction))
    && (!condition.regencies || !!late && condition.regencies.includes(late.regency))
    && (!condition.usurpations || !!late && condition.usurpations.includes(late.usurpation))
    && (condition.mandate === undefined || late?.regencyMandate === condition.mandate)
    && (!condition.heir || !!heir?.alive && (condition.heir === 'alive' || condition.heir === 'minor' && heirAge(state)! < 16 || condition.heir === 'adult' && heirAge(state)! >= 16 || condition.heir === 'playerChild' && heir.childId !== null))
    && (!condition.contextKind || condition.contextKind.some(kind => state.currentContextId?.startsWith(`${kind}:`)))
    && (!condition.contextChild || !!contextChild && Object.entries(condition.contextChild).every(([key, value]) => contextChild[key as keyof typeof contextChild] === value))
    && (condition.contextRecipient === undefined || recipient === condition.contextRecipient)
    && (condition.maxRumors === undefined || state.rumors.length <= condition.maxRumors)
    && (!condition.seenAny || condition.seenAny.some(id => state.lastSeen[id] !== undefined))
    && (!condition.any || condition.any.some(child => conditionMatches(child, state)))
    && (!condition.all || condition.all.every(child => conditionMatches(child, state)));
}

export function choiceVisible(choice: Choice, state: GameState): boolean {
  const condition = structuredClone(choice.condition ?? {});
  if (choice.hidden && hasTalent(state, '洞察') && condition.min?.GUI === 9) condition.min.GUI = 7;
  return conditionMatches(condition, state) && Object.entries(choice.require).every(([key, minimum]) => {
    const requirement = choice.hidden && hasTalent(state, '洞察') && minimum === 9 ? 7 : minimum;
    return state.values[key as Key] >= requirement;
  });
}

export function eventText(event: GameEvent, state: GameState): string {
  const text = event.variants?.find(variant => conditionMatches(variant.condition, state))?.text ?? event.text;
  const origin = origins.find(row => row.id === state.originId)!;
  const child = state.children.find(c => c.id === state.currentContextId);
  const npc = npcIds.includes(state.currentContextId as typeof npcIds[number]) ? state.currentContextId : null;
  const labels: Record<string, string> = { cuier: '翠儿', gugu: '掌事姑姑', li_gonggong: '李公公', deifei: '德妃', queen: '前任皇后', guifei: '贵妃' };
  const words: Record<string, string> = { NAME: state.name, AGE: String(state.age), RANK: state.rank, ORIGIN: origin.name, PLACE: origin.place, HEIR_NAME: state.succession?.heir.name ?? '继承人', LATE_TITLE: lateTitle(state), TARGET_NAME: child?.name ?? (npc ? labels[npc] ?? '旧人' : state.currentContextId === 'legacy:gugu' ? '姑姑实际留下的账册' : state.currentContextId === 'outside' ? '外头受托人' : '当年留下的旧事') };
  return text.replace(/\{(NAME|AGE|RANK|ORIGIN|PLACE|HEIR_NAME|LATE_TITLE|TARGET_NAME)\}/g, (_, word: string) => words[word]);
}

export function choiceAffordable(choice: Choice, state: GameState): boolean {
  return Object.entries(choice.cost).every(([key, cost]) => state.values[key as Key] >= cost);
}

export function resolve(value: number, difficulty: number, luck: number): OutcomeKind {
  if (value >= difficulty + 3) return 'great';
  if (value >= difficulty) return 'success';
  if (difficulty - value <= luck / 2) return 'partial';
  return 'failure';
}

export function evaluateChoice(event: GameEvent, choice: Choice, state: GameState): { kind: OutcomeKind; value: number; difficulty: number } {
  if (!choice.check) return { kind: 'free', value: 0, difficulty: 0 };
  const modifiers = checkModifiers(state, event, choice);
  const value = state.values[choice.check.attr] + rules.valueBase + modifiers.value;
  const difficulty = choice.check.difficulty * rules.difficultyScale + modifiers.difficulty;
  return { kind: resolve(value, difficulty, state.values.FATE), value, difficulty };
}

export function visibleRisk(event: GameEvent, choice: Choice, state: GameState): string {
  const insight = state.values.GUI + (hasTalent(state, '会看眼色') ? 2 : 0);
  if (!choice.check || insight < 4) return '';
  const { value, difficulty } = evaluateChoice(event, choice, state);
  const gap = difficulty - value;
  if (insight < 7) return gap > state.values.FATE / 2 ? '凶险' : gap > 0 ? '需小心' : '寻常';
  return gap > state.values.FATE / 2 ? '恐怕难成' : gap > 0 ? '能过关，需付代价' : '你有把握';
}

function addFlags(state: GameState, flags: string[]) {
  state.flags = [...new Set([...state.flags, ...flags])];
}

function applyValues(state: GameState, effect: Partial<Values>, scaleRep = false) {
  for (const [rawKey, rawValue] of Object.entries(effect)) {
    const key = rawKey as Key;
    let value = rawValue;
    if (scaleRep && key === 'REP') {
      value = state.act === 1 ? roundEven(value * rules.reputationScale) : value * act2Rules.reputationScale;
      if (state.act === 1 && rawValue > 0) value = Math.max(1, value);
    }
    const next = state.values[key] + value;
    state.values[key] = key === 'VIT' && hasTalent(state, '有孕相') ? Math.min(9, clamp(key, next)) : clamp(key, next);
    if (attributes.includes(key as Attribute) && next < 0) addFlags(state, ['attribute_floored']);
  }
}

function fatalCause(state: GameState, eventId: number, choice: string, outcome: Outcome, priorFlags: string[]): string | null {
  if (state.act > 1) {
    const values = { ...state.values };
    for (const [key, value] of Object.entries(outcome.effect)) values[key as Key] = clamp(key as Key, values[key as Key] + value * (key === 'REP' ? act2Rules.reputationScale : 1));
    return outcome.end?.kind === 'death' && conditionMatches(outcome.end.condition ?? {}, { ...state, values, flags: priorFlags }) ? outcome.end.cause ?? '赐死' : null;
  }
  const rule = rules.deathRules.find(rule => rule.event === eventId && rule.choice === choice);
  const repAfter = clamp('REP', state.values.REP + roundEven((outcome.effect.REP ?? 0) * rules.reputationScale));
  return rule && priorFlags.includes(rule.priorFlag) && outcome.flags.includes(rule.punishmentFlag) && repAfter <= rule.threshold ? rule.cause : null;
}

function settle(state: GameState, event: GameEvent, choice: string, outcome: Outcome, kind: OutcomeKind, priorFlags: string[]): { kind: OutcomeKind; text: string; flags: string[] } {
  let effective = outcome;
  let text = eventText({ ...event, text: outcome.text, variants: undefined }, state);
  const cause = kind === 'failure' ? fatalCause(state, event.id, choice, outcome, priorFlags) : null;
  if (cause && hasTalent(state, '命硬') && !state.lifeSaved) {
    state.lifeSaved = true;
    const selectedChoice = event.choices.find(item => item.text === choice)!;
    effective = adjustOutcome(state, event, selectedChoice.partial, selectedChoice);
    for (const key of Object.keys(effective.effect) as Key[]) {
      if ((effective.effect[key] ?? 0) < 0) effective.effect[key] = Math.floor(effective.effect[key]! * 1.5);
    }
    effective.flags.push('命硬救回');
    kind = 'partial';
    text = `你从鬼门关前挣了回来。这一次，伤得更重。${effective.text}`;
  } else if (cause) {
    state.death = cause;
    text = `${text} 这一次，宫门再也没有为你打开。`;
  }
  if (state.act === 2 && (effective.effect.FAV ?? 0) > 0) {
    if (!state.npcs.emperor.alive || state.route === 'service') effective.effect.FAV = 0;
    else if (hasTalent(state, '熬得住') && state.talentUses.favorHalvings > 0) { effective.effect.FAV! *= 0.5; state.talentUses.favorHalvings -= 1; }
  }
  if (effective.flags.includes('did_audience')) state.annual.interacted = true;
  if (effective.flags.includes('did_intimacy')) state.lastIntimacyAge = state.age + 1;
  if (state.pregnancy?.risk === 'high' && effective.enqueue?.some(id => eventById.get(id)?.tags?.includes('childbirth'))) effective.flags.push('did_continue_high_risk');
  applyValues(state, effective.effect, true);
  addFlags(state, effective.flags);
  state.flags = state.flags.filter(flag => !(effective.removeFlags ?? []).includes(flag));
  const changes = effective.changes;
  if (changes?.rank && changes.rank !== state.rank) { state.rank = changes.rank; state.annual.rankChanged = true; }
  if (changes?.route && !(state.route === 'service' && changes.route === 'consort')) state.route = changes.route;
  if (changes?.promotionQualified !== undefined) state.promotionQualified = changes.promotionQualified;
  if (changes?.pregnancy !== undefined) {
    if (!state.pregnancy || changes.pregnancy === null) state.flags = state.flags.filter(flag => flag !== 'did_continue_high_risk');
    state.pregnancy = changes.pregnancy === null ? null : { id: state.pregnancy?.id ?? `pregnancy-${state.turn}`, openedTurn: state.pregnancy?.openedTurn ?? state.turn,
      risk: !state.pregnancy && state.values.VIT <= act2Rules.pregnancyHighRiskVitality ? 'high' : changes.pregnancy.risk };
  }
  if (changes?.addChild) {
    const child = changes.addChild;
    state.children.push({ id: `child-${state.turn}-${state.children.length}`, bornAge: child.kinship === 'birth' ? state.age + 1 : state.age - child.ageYears, alive: true, kinship: child.kinship, royal: child.royal, guardian: child.guardian, name: child.name ?? `第${state.children.length + 1}位${child.royal ? "皇嗣" : "晚辈"}`, registered: child.registered ?? false, adoptedByPlayer: child.adoptedByPlayer ?? false, relation: 0 });
  }
  if (changes?.child) {
    const child = state.children.find(child => child.id === (changes.child!.id === '$context' ? state.currentContextId : changes.child!.id));
    if (!child) throw new Error('这件事对应的孩子已不在日记中。');
    if (changes.child.alive !== undefined) child.alive = child.alive && changes.child.alive;
    if (changes.child.guardian) child.guardian = changes.child.guardian;
    if (changes.child.registered && child.royal) child.registered = true;
    if (changes.child.relationDelta) child.relation = Math.max(-2, Math.min(2, child.relation + changes.child.relationDelta));
  }
  if (effective.flags.includes('did_register_royal_child')) {
    const child = state.children.find(c => c.id === state.currentContextId && c.royal && c.alive);
    if (child) child.registered = true;
  }
  if (state.act === 3) {
    state.lateLife ??= lateDefaults(state);
    Object.assign(state.lateLife, changes?.lateLife);
    if (changes?.lateAction) applyLateAction(state, changes.lateAction);
    if (['withdrawn', 'failed'].includes(state.lateLife.usurpation) || state.lateLife.restriction !== 'none') cancelPlans(state, '夺权已撤回、失败或受到限制', true);
    if (state.succession?.heir.childId) {
      const child = state.children.find(c => c.id === state.succession!.heir.childId)!;
      state.succession.heir.alive = child.alive; state.succession.heir.relation = child.relation;
    }
    if (effective.end?.kind === 'ending') state.ending = lifeEnding(state);
  }
  for (const change of changes?.npcs ?? []) {
    const npc = state.npcs[change.id];
    if (change.alive !== undefined) npc.alive = npc.alive && change.alive;
    npc.relation = Math.max(-2, Math.min(2, npc.relation + (change.relationDelta ?? 0)));
  }
  if (effective.harmedBy && hasTalent(state, '记仇')) state.talentUses.grudges = [...new Set([...state.talentUses.grudges, effective.harmedBy])];
  if (state.act > 1 && !state.death && effective.end?.kind === 'leave_palace') { state.endReason = 'leave_palace'; state.route = 'left'; }
  if (!state.death) for (const id of effective.enqueue ?? []) {
    const contextId = changes?.lateAction === 'change_dynasty' ? `succession:${state.turn}` : changes?.lateAction === 'withdraw' ? `withdrawal:${state.turn}` : state.pregnancy?.id ?? state.currentContextId ?? `event-${state.turn}-${event.id}`;
    if (!state.eventQueue.some(item => item.eventId === id && item.contextId === contextId)) state.eventQueue.push({ eventId: id, queuedTurn: state.turn, contextId });
  }
  if (state.act === 1) state.promotionQualified = state.flags.includes('官女子') && !state.flags.includes('选择留下');
  if ((effective.effect.FAV ?? 0) > 0 && state.firstFavorAge === null) state.firstFavorAge = state.age;
  if (effective.rumor && state.rumors.length < 3) {
    const next = `rumor_${state.rumors.length + 1}`;
    state.rumors.push(next);
    addFlags(state, [next]);
  }
  return { kind, text, flags: [...effective.flags] };
}

function delta(before: Values, after: Values): Partial<Values> {
  return Object.fromEntries(Object.entries(after).filter(([key, value]) => value !== before[key as Key])
    .map(([key, value]) => [key, value - before[key as Key]]));
}

function settlePending(state: GameState) {
  if (!state.pending) return;
  const pending = state.pending;
  state.pending = null;
  const event = eventById.get(pending.eventId)!;
  const before = { ...state.values };
  const result = settle(state, event, pending.choice, pending.outcome, 'failure', pending.priorFlags);
  state.history.push({ step: state.step, eventId: event.id, title: '迟来的处分', choice: pending.choice, source: 'event', act: state.act, age: state.age, turn: state.turn,
    ...result, delta: delta(before, state.values) });
}

function paySalary(state: GameState) {
  if (state.annual.salaryPeriodsPaid) return;
  const salary = state.act === 1 ? rules.salary : state.act === 3 ? lateSalary(state) : act2Rules.ranks.find(row => row.name === state.rank)!.salary;
  const family = state.act > 1 && ['0', '1'].includes(state.originId) && !state.flags.includes('family_support_lost') ? act2Rules.familySupport : 0;
  applyValues(state, { SIL: salary * (hasTalent(state, '会攒钱') ? 1.5 : 1) + family });
  state.annual.salaryPeriodsPaid = 1;
}

function settleYear(state: GameState) {
  const oldRank = state.rank;
  const current = act2Rules.ranks.find(row => row.name === oldRank)!;
  const grace = state.firstFavorAge !== null && state.age < state.firstFavorAge + act2Rules.favorGraceYears;
  if (state.route === 'consort' && state.npcs.emperor.alive) {
    if (!grace && !state.annual.interacted && state.firstFavorAge !== null) applyValues(state, { FAV: -act2Rules.favorDecay * (hasTalent(state, '狐媚') ? 0.5 : 1) });
    if (hasTalent(state, '狐媚')) applyValues(state, { TAI: -1 });
    state.demoteCounter = !grace && state.firstFavorAge !== null && state.values.FAV < current.favor * act2Rules.demoteRatio ? state.demoteCounter + 1 : 0;
  }
  if (state.annual.rankChanged) { state.demoteCounter = 0; return; }
  if (state.route === 'consort' && state.demoteCounter >= act2Rules.demoteYears && ranks.indexOf(oldRank) > 1) {
    state.rank = ranks[ranks.indexOf(oldRank) - 1];
  } else if (state.npcs.emperor.alive && !state.flags.includes('case_unresolved')) {
    const next = act2Rules.ranks[ranks.indexOf(oldRank) + 1];
    const royal = state.children.some(child => child.alive && child.royal);
    if (next && (oldRank !== '宫女' || (state.route === 'open' && state.age < 25 && state.flags.includes('seek_promotion')))
      && state.route !== 'service' && (state.values.FAV >= next.favor || (oldRank === '宫女' && state.flags.includes('promotion_recommended')))
      && state.values.REP >= next.reputation && state.values.TAI >= (next.tai ?? 0) && state.values.STA >= (next.status ?? 0)
      && (!next.royalChild || royal) && (!next.royalChildOrTai || royal || state.values.TAI >= next.royalChildOrTai)
      && (next.flags ?? []).every(flag => state.flags.includes(flag)) && (next.excludeFlags ?? []).every(flag => !state.flags.includes(flag))) {
      state.rank = next.name as GameState['rank'];
      state.route = 'consort';
      state.flags = state.flags.filter(flag => !['seek_promotion', 'promotion_recommended'].includes(flag));
    }
  }
  if (state.rank !== oldRank) {
    state.demoteCounter = 0;
    state.annual.rankChanged = true;
    state.history.push({ source: 'settlement', act: state.act, age: state.age + 1, turn: state.turn, step: state.step, eventId: null,
      title: ranks.indexOf(state.rank) > ranks.indexOf(oldRank) ? '年末封位' : '年末降位', choice: '年度结算', kind: 'free',
      text: `册上的位分从${oldRank}改为${state.rank}。新的俸银，从来年算起。`, delta: {}, flags: [], rankFrom: oldRank, rankTo: state.rank });
  }
}

function drawEvent(state: GameState): number {
  const available = (event: GameEvent) => (event.act ?? 1) === state.act && event.timing !== 'followup'
    && !(event.once && state.lastSeen[event.id] !== undefined)
    && (state.lastSeen[event.id] === undefined || state.turn - state.lastSeen[event.id] >= (event.cooldown ?? rules.cooldown));
  for (const event of events.filter(event => (event.priority ?? 0) > 0 && available(event) && conditionMatches(event.condition, state))) {
    if (!state.eventQueue.some(item => item.eventId === event.id)) state.eventQueue.push({ eventId: event.id, queuedTurn: state.turn });
  }
  const queued = takeQueued(state, 'main');
  if (queued !== null) return queued;
  const candidates = events.filter(event => {
    const condition = structuredClone(event.condition);
    if (event.id === 1060 && hasTalent(state, '学业好')) condition.min!.REP = condition.min!.REP! - 5;
    return available(event) && !(event.priority ?? 0)
      && conditionMatches(condition, state)
      && event.choices.some(choice => choiceVisible(choice, state) && choiceAffordable(choice, state));
  });
  if (!candidates.length) throw new Error('这一步没有可用事件，请检查事件数据。');
  const weight = (event: GameEvent) => event.weight * (event.tags?.includes('pregnancy') && hasTalent(state, '有孕相') ? 2 : 1);
  let ticket = random(state) * candidates.reduce((sum, event) => sum + weight(event), 0);
  const chosen = candidates.find(event => (ticket -= weight(event)) < 0)!;
  setContext(state, chosen);
  return chosen.id;
}

function setContext(state: GameState, event: GameEvent, contextId?: string) {
  const child = state.children.find(child => child.alive && (event.condition.child === 'royalAlive' ? child.royal : event.condition.child === 'birthAlive' ? child.kinship === 'birth' : event.condition.child === 'entrustedAlive' ? child.kinship === 'entrusted' : true));
  state.currentContextId = contextId ?? (event.condition.child ? child?.id : null) ?? state.pregnancy?.id ?? `event-${state.turn}-${event.id}`;
  if (state.act === 3 && contextId === undefined) {
    const alive = state.children.filter(c => c.alive).sort((a, b) => b.bornAge - a.bornAge || a.id.localeCompare(b.id));
    const young = event.id === 3013 ? alive.find(c => c.royal) ?? alive[0] : alive[0];
    if ([3013, 3014, 3015].includes(event.id)) state.currentContextId = young?.id ?? (event.id === 3015 ? legacyTarget(state) : 'self');
    if (event.id === 3010) state.currentContextId = state.flags.some(f => ['顾家', 'did_late_reply', 'did_late_support', 'did_family_plea'].includes(f)) ? 'outside' : 'self';
    if (event.id === 3012) {
      state.currentContextId = !state.npcs.gugu.alive && state.flags.includes('gugu_legacy') ? 'legacy:gugu' : legacyTarget(state);
    }
  }
}

function legacyTarget(state: GameState): string {
  const promises: Record<string, typeof npcIds[number]> = { did_keep_cuier_promise: 'cuier', did_help_cuier_once: 'cuier', did_cover_cuier: 'cuier', did_save_gugu: 'gugu', did_sign_li_staff: 'li_gonggong', know_li_signature: 'li_gonggong', did_deifei_late_task: 'deifei', did_limit_deifei: 'deifei' };
  for (const entry of [...state.history].reverse()) for (const flag of entry.flags) {
    const id = promises[flag];
    if (id && state.npcs[id].alive) return id;
  }
  for (const id of ['cuier', 'gugu', 'li_gonggong', 'deifei'] as const) if (state.npcs[id].alive && state.history.some(entry => entry.flags.some(flag => flag.includes(id)))) return id;
  return state.flags.some(f => ['顾家', 'did_late_reply', 'did_late_support', 'did_family_plea'].includes(f)) ? 'outside' : 'self';
}

export function startAct3(state: GameState): GameState {
  if (state.age !== 45 || state.death || state.route === 'left' || state.endReason) throw new Error('这段人生不能进入第三幕。');
  const next = structuredClone(state);
  next.act = 3; next.step = 1; next.maxSteps = 12;
  prepareLateRound(next); paySalary(next);
  next.currentEventId = drawEvent(next); next.phase = 'choice';
  return next;
}

function takeQueued(state: GameState, timing: 'main' | 'followup'): number | null {
  state.eventQueue.sort((a, b) => (eventById.get(b.eventId)!.priority ?? 0) - (eventById.get(a.eventId)!.priority ?? 0) || a.queuedTurn - b.queuedTurn || a.eventId - b.eventId);
  for (let index = 0; index < state.eventQueue.length;) {
    const item = state.eventQueue[index];
    const event = eventById.get(item.eventId)!;
    const condition = { ...event.condition };
    if (event.timing !== 'followup') { delete condition.minAge; delete condition.maxAge; delete condition.minStep; delete condition.maxStep; }
    const invalid = (event.act ?? 1) !== state.act || condition.routes && !condition.routes.includes(state.route)
      || (condition.npcAlive ?? []).some(id => !state.npcs[id].alive)
      || event.timing === 'followup' && condition.pregnancy && !state.pregnancy;
    const repeated = event.timing === 'followup' && item.contextId && state.history.some(entry => entry.eventId === event.id && entry.contextId === item.contextId);
    if (invalid || repeated) { state.eventQueue.splice(index, 1); continue; }
    const contextState = { ...state };
    setContext(contextState, event, item.contextId);
    if ((event.timing ?? 'main') === timing && conditionMatches(condition, contextState) && event.choices.some(choice => choiceVisible(choice, contextState) && choiceAffordable(choice, contextState))) {
      state.eventQueue.splice(index, 1);
      state.currentContextId = contextState.currentContextId;
      return event.id;
    }
    index += 1;
  }
  return null;
}

export function createGame(name: string, originId: string, allocation: Record<Attribute, number>, selected: number[], seed: number, allocationPoints = rules.allocationPoints): GameState {
  const origin = origins.find(origin => origin.id === originId);
  if (!origin) throw new Error('请选择出身。');
  if (attributes.some(key => !Number.isInteger(allocation[key]) || allocation[key] < 0 || allocation[key] > rules.allocationCap)
    || attributes.reduce((sum, key) => sum + allocation[key], 0) !== allocationPoints) throw new Error('请分完资质点数，每项最多八点。');
  let budget = 4;
  const checked: number[] = [];
  for (const id of selected) {
    if (!eligibleTalents(checked, budget).some(talent => talent.id === id)) throw new Error('性情点数或互斥规则不符。');
    checked.push(id);
    budget -= talentById.get(id)!.points;
  }
  if (budget > 0 && eligibleTalents(checked, budget).length) throw new Error('请选择完四点性情。');
  const state: GameState = {
    version: 3, lateLife: null, succession: null, ending: null, act: 1, age: 14, turn: 1, rank: '宫女', route: 'open', promotionQualified: false,
    pregnancy: null, children: [], npcs: initialNpcs(),
    demoteCounter: 0, firstFavorAge: null, lastIntimacyAge: null,
    talentUses: { favorHalvings: 2, grudges: [] }, eventQueue: [], currentContextId: null,
    annual: { salaryPeriodsPaid: 1, interacted: false, mainResolved: false, rankChanged: false, followups: 0 }, endReason: null,
    name: name.trim().slice(0, 16) || '清禾', originId, seed: seed >>> 0, rng: seed >>> 0,
    allocationPoints, talents: [...selected], values: { ...allocation, STA: origin.status, REP: origin.reputation, SIL: origin.silver, FAV: 0, TAI: 0 },
    flags: [], rumors: [], lastSeen: {}, step: 1, maxSteps: rules.steps + (selected.some(id => talentById.get(id)?.name === '熬得住') ? 4 : 0),
    phase: 'choice', currentEventId: null, history: [], pending: null, lifeSaved: false, death: null,
  };
  applyValues(state, origin.bonus);
  applyValues(state, startingEffects(selected));
  if (hasTalent(state, '野心')) addFlags(state, ['野心', 'enemy_gugu', 'enemy_li_gonggong', 'enemy_guifei']);
  state.npcs = initialNpcs(state.flags);
  applyValues(state, { SIL: rules.salary * (hasTalent(state, '会攒钱') ? 1.5 : 1) });
  state.currentEventId = drawEvent(state);
  return state;
}

export function choose(state: GameState, choiceIndex: number): GameState {
  if (state.phase !== 'choice' || state.currentEventId === null) throw new Error('这一步已经落定。');
  const event = eventById.get(state.currentEventId)!;
  if (state.act > 1) {
    const condition = { ...event.condition };
    if ((event.priority ?? 0) > 0 && event.timing !== 'followup') { delete condition.minAge; delete condition.maxAge; delete condition.minStep; delete condition.maxStep; }
    if (!conditionMatches(condition, state)) throw new Error('这件事的身份或前提已经改变，当前无法继续。');
  }
  const choice = event.choices[choiceIndex];
  if (!choice || !choiceVisible(choice, state) || !choiceAffordable(choice, state)) throw new Error('当前无法选择这一项。');
  const next = structuredClone(state);
  const before = { ...next.values };
  const priorFlags = [...next.flags];
  const result = evaluateChoice(event, choice, next);
  applyValues(next, Object.fromEntries(Object.entries(choice.cost).map(([key, cost]) => [key, -cost])));
  const costDelta = delta(before, next.values);
  let outcome = result.kind === 'failure' ? choice.failure : result.kind === 'partial' ? choice.partial
    : result.kind === 'great' ? choice.great ?? choice.success : choice.success;
  outcome = adjustOutcome(next, event, outcome, choice);
  const target = choice.targetNpc ?? event.targetNpc;
  if (choice.check && target && hasTalent(next, '记仇')) next.talentUses.grudges = next.talentUses.grudges.filter(id => id !== target);
  let settled = { kind: result.kind, text: outcome.text, flags: [...outcome.flags] };
  let ownBefore = { ...next.values };
  let postponed = false;
  const delayable = (next.act === 1 || (!outcome.changes && !outcome.end && !outcome.enqueue && event.timing !== 'followup')) && !(next.act === 3 && next.step >= next.maxSteps);
  if (result.kind === 'failure' && hasTalent(next, '隐忍') && !next.pending && delayable) {
    next.pending = { dueTurn: next.turn + 3, eventId: event.id, choice: choice.text, outcome, priorFlags };
    addFlags(next, outcome.flags);
    settled.text = `你暂时压下了这件事。处分将在${next.act === 3 ? '六年' : next.act === 1 ? '三季' : '三年'}后追来；在那之前再失手，旧账会一并结算。`;
    postponed = true;
  } else {
    if (result.kind === 'failure' && next.pending) settlePending(next);
    ownBefore = { ...next.values };
    if (!next.death) settled = settle(next, event, choice.text, outcome, result.kind, priorFlags);
    else settled = { kind: 'failure', text: '旧日的处分先追了上来。眼前这件事，没能再继续。', flags: [] };
  }
  const ownDelta = delta(ownBefore, next.values);
  for (const [key, amount] of Object.entries(costDelta)) ownDelta[key as Key] = (ownDelta[key as Key] ?? 0) + amount;
  next.lastSeen[event.id] = next.turn;
  next.history.push({ step: next.step, eventId: event.id, title: event.title, choice: choice.text, ...settled,
    delta: ownDelta, postponed, source: 'event', act: next.act, age: next.age, turn: next.turn, choiceId: choice.id ?? `choice-${choiceIndex}`, contextId: next.currentContextId ?? undefined });
  if (event.timing !== 'followup') next.annual.mainResolved = true;
  next.phase = 'result';
  return next;
}

export function advance(state: GameState): GameState {
  if (state.phase !== 'result') throw new Error('先决定眼前这件事。');
  const next = structuredClone(state);
  if (next.route === 'left' && next.pending) settlePending(next);
  if (next.route === 'left' && !next.death) return finishLife(next);
  if (next.ending && !next.death) { settlePending(next); return finishLife(next); }
  if (!next.death) {
    const followup = takeQueued(next, 'followup');
    if (followup !== null) {
      if (++next.annual.followups > 3) throw new Error('同年后续事件过多，请检查剧情链。');
      next.phase = 'choice'; next.currentEventId = followup; return next;
    }
  }
  if (next.act === 2 && !next.death) {
    if (next.age + 1 >= act2Rules.endAge) settlePending(next);
    if (!next.death) settleYear(next);
    if (!next.death) {
      next.age += 1;
      next.turn += 1;
      next.step += 1;
      next.annual = { salaryPeriodsPaid: 0, interacted: false, mainResolved: false, rankChanged: false, followups: 0 };
      if (next.age >= act2Rules.endAge) {
        next.act = 3; next.step = 1; next.maxSteps = 12; next.phase = 'interlude'; next.currentEventId = null;
        return startAct3(next);
      }
      if (next.pending && next.pending.dueTurn <= next.turn) settlePending(next);
      if (!next.death) { paySalary(next); next.currentEventId = drawEvent(next); next.phase = 'choice'; return next; }
    }
  }
  if (next.death) {
    return finishLife(next);
  }
  if (next.act === 3) {
    if (!next.annual.mainResolved) { next.phase = 'choice'; next.currentEventId = drawEvent(next); return next; }
    if (next.step >= next.maxSteps) settlePending(next);
    if (next.death) return finishLife(next);
    if (next.annual.salaryPeriodsPaid < 2) {
      const family = ['0', '1'].includes(next.originId) && !next.flags.includes('family_support_lost') ? act2Rules.familySupport : 0;
      applyValues(next, { SIL: lateSalary(next) * (hasTalent(next, '会攒钱') ? 1.5 : 1) + family }); next.annual.salaryPeriodsPaid = 2;
    }
    if ([55, 61, 67].includes(next.age)) {
      const before = { ...next.values }; applyValues(next, { VIT: -1 });
      next.history.push({ step: next.step, turn: next.turn, act: 3, age: next.age + 2, source: 'settlement', eventId: null, title: '年岁留下的痕迹', choice: '两年结算', kind: 'free', text: '你比从前更容易疲倦，做事也慢了下来。', flags: [], delta: delta(before, next.values) });
    }
    next.age += 2; next.turn++;
    if (next.step >= next.maxSteps) return finishLife(next);
    next.step++; next.annual = { salaryPeriodsPaid: 0, interacted: false, mainResolved: false, rankChanged: false, followups: 0 };
    if (next.pending && next.pending.dueTurn <= next.turn) settlePending(next);
    if (next.death) return finishLife(next);
    prepareLateRound(next); paySalary(next);
    const first = takeQueued(next, 'followup');
    if (first !== null) { next.annual.followups++; next.currentEventId = first; }
    else next.currentEventId = drawEvent(next);
    next.phase = 'choice'; return next;
  }
  if (next.step >= next.maxSteps) {
    if (!next.death) settlePending(next);
    if (next.death) return finishLife(next);
    next.age += 0.25;
    next.turn += 1;
    next.act = 2;
    next.step = 1;
    next.maxSteps = act2Rules.endAge - next.age;
    if (next.promotionQualified) { next.rank = '官女子'; next.route = 'consort'; }
    const relations = initialNpcs(next.flags);
    for (const id of npcIds) next.npcs[id].relation = relations[id].relation;
    next.annual = { salaryPeriodsPaid: 0, interacted: false, mainResolved: false, rankChanged: false, followups: 0 };
    paySalary(next);
    next.phase = 'choice';
    next.currentEventId = drawEvent(next);
    return next;
  }
  next.step += 1;
  next.turn += 1;
  next.age += 0.25;
  if (next.pending && next.pending.dueTurn <= next.turn) settlePending(next);
  if (next.death) {
    return finishLife(next);
  }
  applyValues(next, { SIL: rules.salary * (hasTalent(next, '会攒钱') ? 1.5 : 1) });
  next.currentEventId = drawEvent(next);
  next.phase = 'choice';
  return next;
}
