import { advance, choose, createGame, choiceAffordable, choiceVisible, conditionMatches } from '../src/core/game';
import { eventById, events, origins, rules } from '../src/data';
import { ranks } from '../src/core/types';
import { eligibleTalents } from '../src/core/talents';

export function simulate(count: number, policy: string, stopAt45 = true) {
  const allocation = policy === 'risky' ? { CHR: 5, TAL: 4, GUI: 7, VIT: 5, FATE: 0 } : policy === 'risky_low' ? { CHR: 8, TAL: 5, GUI: 0, VIT: 8, FATE: 0 }
    : policy === 'power_low' ? { CHR: 5, TAL: 5, GUI: 8, VIT: 3, FATE: 0 }
    : policy === 'lineage' ? { CHR: 5, TAL: 2, GUI: 8, VIT: 5, FATE: 1 }
    : policy === 'power' ? { CHR: 5, TAL: 2, GUI: 8, VIT: 3, FATE: 3 }
    : policy === 'charm' ? { CHR: 8, TAL: 3, GUI: 4, VIT: 3, FATE: 3 }
    : { CHR: 4, TAL: 4, GUI: 5, VIT: 4, FATE: 4 };
  const preferred: Record<number, string> = { 2009: 'recommend', 2010: 'show', 2014: 'recommend', 2034: 'go', 2035: 'favor', 2036: 'doctor', 2037: 'continue', 2038: 'extra', 2042: 'audience', 2043: 'stay' };
  if (['power', 'power_low', 'charm', 'care', 'lineage'].includes(policy)) Object.assign(preferred, { 2005: 'pay', 2007: 'safe', 2019: 'give', 2024: 'manage', 2030: 'own', 2040: 'record', 2041: 'raise', 3007: 'accept', 3008: 'records', 3009: 'usurp', 3011: 'verify', 3013: 'nominate', 3016: 'purge', 3017: 'control', 3018: 'mandate', 3019: 'crown' });
  if (!['power', 'power_low', 'lineage'].includes(policy)) Object.assign(preferred, { 3009: 'curtain', 3016: 'limit', 3017: 'withdraw', 3018: 'withdraw' });
  const stats = { policy, runs: count, entered: [0, 0, 0], deaths: {} as Record<string, number>, deathAges: {} as Record<string, number>, exits: {} as Record<string, number>, ranks: {} as Record<string, number>, answer: 0, highRank: 0, consort: 0, pregnant: 0, liveBirthRuns: 0, attempts: 0, liveBirths: 0, maternalDeaths: 0, intimacy: 0, eligibleYears: 0, draws: 0, care: {} as Record<string, number[]>, vitality: {} as Record<string, number[]>, peakFavor: [] as number[], silver: [] as number[], witnesses: {} as Record<string, unknown> };
  const diagnostics = {
    confirmed: 0, continued: 0, terminated: 0, birthOutcomes: {} as Record<string, number>,
    birthStrata: {} as Record<string, { attempts: number; live: number; maternalDeaths: number; saved: number }>,
    pairedCare: { snapshots: 0, basicLive: 0, paidLive: 0, improved: 0, worse: 0 },
    firstFavorWait: [] as number[], promotions: {} as Record<string, number[]>, rankAt45: {} as Record<string, number>,
    silverAt: {} as Record<string, number[]>, favorNet: [] as number[],
    politicalStages: {} as Record<string, { draws: number; affordable: number; outcomes: Record<string, number>; funds: number[]; heirAges: number[] }>,
    hiddenEligible: 0, lawfulRegency: 0, adultHeir: 0, minorHeir: 0,
    poolMin: {} as Record<string, number>, repeatedDaily: 0, oldPeople: 0,
    cancellations: {} as Record<string, number>, lifeSavedRuns: 0,
  };
  const quantiles = (values: number[]) => { values.sort((a, b) => a - b); return values.length ? { n: values.length, min: values[0], p50: values[Math.ceil(values.length * .5) - 1], p90: values[Math.ceil(values.length * .9) - 1], max: values.at(-1) } : { n: 0 }; };
  for (let seed = 1; seed <= count; seed++) {
    let selected: number[] = policy.startsWith('risky') ? [22] : policy === 'lineage' ? [20, 1] : ['power', 'power_low'].includes(policy) ? [25] : [1, 2, 3, 5];
    if (policy === 'mixed') { selected = []; let budget = 4; while (budget > 0) { const pool = eligibleTalents(selected, budget); if (!pool.length) break; const t = pool[(seed + selected.length * 7) % pool.length]; selected.push(t.id); budget -= t.points; } }
    let run = createGame('校准见证', origins[seed % 4].id, allocation, selected, seed);
    let steps = 0, peak = 0, maximumRank = 0, born = false, pregnant = false, consort = false, enteredAge = 18;
    let hidden = false, regent = false;
    const observedAges = new Set<number>();
    const entered = new Set<number>(); const trace: { event: number; choice: number; id?: string }[] = [];
    while (run.phase === 'choice' && (!stopAt45 || run.act < 3)) {
      if (++steps > 150) throw new Error(`循环：${policy}/${seed}`);
      entered.add(run.act); maximumRank = Math.max(maximumRank, ranks.indexOf(run.rank));
      if (run.act === 2 && run.step === 1) enteredAge = run.age;
      if (run.act === 3 && !observedAges.has(run.age)) {
        observedAges.add(run.age);
        if ([45, 49, 51, 53, 55].includes(run.age)) (diagnostics.silverAt[run.age] ??= []).push(run.values.SIL);
        if (run.age === 45) diagnostics.rankAt45[run.rank] = (diagnostics.rankAt45[run.rank] ?? 0) + 1;
        hidden ||= run.rumors.length === 3 || run.flags.includes('野心');
      }
      regent ||= run.lateLife?.regency === 'active';
      if (run.act > 1 && !run.annual.mainResolved) {
        const pool = events.filter(e => (e.act ?? 1) === run.act && !(e.priority ?? 0) && e.timing !== 'followup'
          && conditionMatches(e.condition, run) && (!e.once || run.lastSeen[e.id] === undefined)
          && (run.lastSeen[e.id] === undefined || run.turn - run.lastSeen[e.id] >= (e.cooldown ?? rules.cooldown))
          && e.choices.some(c => choiceVisible(c, run) && choiceAffordable(c, run))).length;
        const key = `${run.act}:${run.route}`; diagnostics.poolMin[key] = Math.min(diagnostics.poolMin[key] ?? Infinity, pool);
      }
      if (run.act === 2) { consort ||= run.route === 'consort'; if (!run.annual.mainResolved && conditionMatches({ pregnancy: 'eligible' }, run)) stats.eligibleYears++; }
      const event = eventById.get(run.currentEventId!)!;
      const opts = event.choices.map((c, i) => ({ c, i })).filter(({ c }) => choiceVisible(c, run) && choiceAffordable(c, run));
      if (!opts.length) throw new Error(`空池：${policy}/${seed}/${event.id}`);
      const first: Record<number, number> = { 1001: 1, 1003: 2, 1010: 1, 1013: 1, 1014: 1, 1022: 1, 1024: 1, 1030: 2, 1031: 1, 1040: run.values.VIT <= 3 ? 1 : 2, 1041: 1, 1042: 2 };
      const risky: Record<number, number> = { 1011: run.flags.includes('stain_偷窃') ? 2 : 0, 1014: 1, 1020: 1, 1021: 1, 1023: 1, 1025: 1, 1030: 0, 1031: 2, 1040: 1, 1041: 0, 1042: 0 };
      const latePreferred = event.id === 3009 && run.currentContextId?.startsWith('majority:') ? ['power', 'power_low', 'lineage'].includes(policy) ? 'keep' : 'return'
        : event.id === 3013 && ['power', 'power_low', 'lineage'].includes(policy) && !opts.some(({ c }) => c.id === 'nominate') ? 'adopt' : preferred[event.id];
      const pick = policy === 'mixed' ? opts[(seed + steps - 1) % opts.length]
        : run.act === 1 && policy.startsWith('risky') ? opts.find(({ i }) => i === (risky[event.id] ?? 0)) ?? opts[0]
        : run.act === 1 && ['power', 'power_low', 'charm', 'care', 'lineage'].includes(policy) ? opts.find(({ i }) => i === (first[event.id] ?? 0)) ?? opts[0]
        : opts.find(({ c }) => c.id === latePreferred) ?? opts[0];
      trace.push({ event: event.id, choice: pick.i, id: pick.c.id });
      const result = choose(run, pick.i);
      if (event.id === 2036) { pregnant = true; stats.draws++; }
      if (!run.pregnancy && result.pregnancy) diagnostics.confirmed++;
      if (event.id === 2037 && result.eventQueue.some(q => q.eventId === 2038)) diagnostics.continued++;
      if (run.pregnancy && !result.pregnancy && event.id !== 2038) diagnostics.terminated++;
      if (run.act === 2 && run.firstFavorAge === null && result.firstFavorAge !== null) diagnostics.firstFavorWait.push(result.firstFavorAge - enteredAge);
      if (event.id >= 3016) {
        const row = diagnostics.politicalStages[event.id] ??= { draws: 0, affordable: 0, outcomes: {}, funds: [], heirAges: [] };
        row.draws++; row.affordable += Number(choiceAffordable(event.choices[1], run)); row.funds.push(run.values.SIL);
        if (run.succession) row.heirAges.push(Math.max(run.age, run.succession.changedAge) - run.succession.heir.bornAge);
        const outcome = `${pick.c.id}:${result.history.at(-1)!.kind}`; row.outcomes[outcome] = (row.outcomes[outcome] ?? 0) + 1;
      }
      if (event.id === 3009 && run.currentContextId?.startsWith('succession:')) {
        if (run.succession && run.succession.changedAge - run.succession.heir.bornAge < 16) diagnostics.minorHeir++;
        else diagnostics.adultHeir++;
      }
      if (event.id >= 3001 && event.id <= 3006 && run.lastSeen[event.id] !== undefined) diagnostics.repeatedDaily++;
      if (event.id === 3012) diagnostics.oldPeople++;
      if (result.lastIntimacyAge !== run.lastIntimacyAge) stats.intimacy++;
      if (event.id === 2038) {
        stats.attempts++; const live = result.children.some(c => c.alive && c.kinship === 'birth' && !run.children.some(old => old.id === c.id));
        stats.liveBirths += Number(live); born ||= live; stats.maternalDeaths += Number(Boolean(result.death));
        for (const [group, key] of [[stats.care, pick.c.id!], [stats.vitality, String(run.values.VIT)]] as const) { const row = group[key] ??= [0, 0]; row[0]++; row[1] += Number(live); }
        const key = `${run.pregnancy?.risk}/VIT${run.values.VIT}/FATE${run.values.FATE}/${selected.includes(23) ? '有孕相' : '无孕相'}/${pick.c.id}`;
        const row = diagnostics.birthStrata[key] ??= { attempts: 0, live: 0, maternalDeaths: 0, saved: 0 };
        row.attempts++; row.live += Number(live); row.maternalDeaths += Number(Boolean(result.death)); row.saved += Number(!run.lifeSaved && result.lifeSaved);
        const kind = result.history.at(-1)!.kind; diagnostics.birthOutcomes[kind] = (diagnostics.birthOutcomes[kind] ?? 0) + 1;
        if (event.choices.every(c => choiceVisible(c, run) && choiceAffordable(c, run))) {
          const births = event.choices.map((_, i) => choose(run, i).children.length > run.children.length);
          diagnostics.pairedCare.snapshots++; diagnostics.pairedCare.basicLive += Number(births[0]); diagnostics.pairedCare.paidLive += Number(births[1]);
          diagnostics.pairedCare.improved += Number(!births[0] && births[1]); diagnostics.pairedCare.worse += Number(births[0] && !births[1]);
        }
      }
      peak = Math.max(peak, result.values.FAV);
      const next = advance(result);
      if (run.act === 2 && next.turn > run.turn) diagnostics.favorNet.push(next.values.FAV - run.values.FAV);
      for (const entry of next.history.slice(result.history.length)) if (entry.rankTo && ranks.indexOf(entry.rankTo) > ranks.indexOf(entry.rankFrom!)) (diagnostics.promotions[entry.rankTo] ??= []).push(entry.age!);
      for (const q of result.eventQueue) if (next.currentEventId !== q.eventId && !next.eventQueue.some(n => n.eventId === q.eventId && n.contextId === q.contextId)) {
        const reason = next.death ? 'death' : next.phase === 'finished' ? 'ending' : next.lateLife?.usurpation === 'withdrawn' ? 'withdrawal' : 'precondition';
        const key = `${q.eventId}:${reason}`; diagnostics.cancellations[key] = (diagnostics.cancellations[key] ?? 0) + 1;
      }
      run = next;
    }
    maximumRank = Math.max(maximumRank, ranks.indexOf(run.rank));
    if (run.act === 3) entered.add(3);
    for (const act of entered) stats.entered[act - 1]++;
    stats.consort += Number(consort); stats.pregnant += Number(pregnant); stats.liveBirthRuns += Number(born);
    diagnostics.hiddenEligible += Number(hidden); diagnostics.lawfulRegency += Number(regent); diagnostics.lifeSavedRuns += Number(run.lifeSaved);
    if (run.age === 69) (diagnostics.silverAt[69] ??= []).push(run.values.SIL);
    stats.answer += Number(maximumRank >= 2); stats.highRank += Number(maximumRank >= 5);
    stats.ranks[run.rank] = (stats.ranks[run.rank] ?? 0) + 1;
    const end = run.death ? `death:${run.act}:${run.death}` : run.act === 3 && stopAt45 ? 'ready_act3' : run.endReason ?? run.phase;
    stats.exits[end] = (stats.exits[end] ?? 0) + 1;
    if (run.death) { const key = `${run.act}:${run.death}`; stats.deaths[key] = (stats.deaths[key] ?? 0) + 1; stats.deathAges[String(run.age)] = (stats.deathAges[String(run.age)] ?? 0) + 1; }
    stats.peakFavor.push(peak); stats.silver.push(run.values.SIL);
    const kinds = [end, `${end}:origin${run.originId}`, ...(maximumRank >= 5 ? ['high_rank'] : []), ...(born ? ['live_birth'] : []), ...(run.children.some(c => c.alive && c.royal && c.bornAge >= 35) ? ['young_heir'] : [])];
    for (const key of kinds) stats.witnesses[key] ??= { seed, origin: run.originId, allocation, selected, trace, age: run.age, rank: run.rank, values: run.values, children: run.children, end };
  }
  stats.peakFavor.sort((a, b) => a - b); stats.silver.sort((a, b) => a - b);
  return { ...stats, peakFavor: [stats.peakFavor[Math.ceil(count / 2) - 1], stats.peakFavor[Math.ceil(count * .9) - 1], stats.peakFavor.at(-1)], silver: [stats.silver[Math.ceil(count / 2) - 1], stats.silver[Math.ceil(count * .9) - 1]],
    diagnostics: { ...diagnostics, firstFavorWait: quantiles(diagnostics.firstFavorWait), favorNet: quantiles(diagnostics.favorNet),
      silverAt: Object.fromEntries(Object.entries(diagnostics.silverAt).map(([age, values]) => [age, quantiles(values)])),
      promotions: Object.fromEntries(Object.entries(diagnostics.promotions).map(([rank, ages]) => [rank, quantiles(ages)])),
      politicalStages: Object.fromEntries(Object.entries(diagnostics.politicalStages).map(([id, row]) => [id, { ...row, funds: quantiles(row.funds), heirAges: quantiles(row.heirAges) }])) } };
}
