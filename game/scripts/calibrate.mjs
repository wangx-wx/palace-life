import { build } from 'esbuild';
import { parseArgs } from 'node:util';
import { writeFile } from 'node:fs/promises';
const { values } = parseArgs({ options: { seeds: { type: 'string', default: '400' }, output: { type: 'string' }, sweep: { type: 'boolean' }, birth: { type: 'boolean' }, full: { type: 'boolean' }, risks: { type: 'boolean' }, policy: { type: 'string' } } });
if (!Number.isInteger(Number(values.seeds)) || Number(values.seeds) < 1) throw new Error('seeds须为正整数');
const bundled = await build({ stdin: { contents: "export {simulate} from './scripts/simulate.ts'; export {events, act2Rules} from './src/data';", resolveDir: new URL('..', import.meta.url).pathname, loader: 'ts' }, bundle: true, platform: 'node', format: 'esm', write: false });
const { simulate, events, act2Rules } = await import(`data:text/javascript;base64,${Buffer.from(bundled.outputFiles[0].text).toString('base64')}`);
const original = structuredClone(events); const baseDecay = act2Rules.favorDecay;
const historical = { birth: 4, basicBirth: 6, restWeight: 5, paidRecovery: 0 };
const candidates = values.birth ? [
  { name: 'paid-birth-3.5', weight: 24, decay: 1, pregnancy: 16, recovery: 3, birth: 3.5, restWeight: 5 },
  { name: 'rest-8', weight: 24, decay: 1, pregnancy: 16, recovery: 3, birth: 3.5, restWeight: 8 },
  { name: 'rest-12', weight: 24, decay: 1, pregnancy: 16, recovery: 3, birth: 3.5, restWeight: 12 },
] : values.sweep ? [
  { ...historical, name: 'baseline', weight: 8, decay: 3, pregnancy: 8, recovery: 1 },
  ...[16, 24].map(weight => ({ ...historical, name: `favor-${weight}`, weight, decay: 3, pregnancy: 8, recovery: 1 })),
  ...[2, 1].map(decay => ({ ...historical, name: `decay-${decay}`, weight: 24, decay, pregnancy: 8, recovery: 1 })),
  ...[2, 3, 4].map(recovery => ({ ...historical, name: `recovery-${recovery}`, weight: 24, decay: 1, pregnancy: 8, recovery })),
  ...[16, 24].map(pregnancy => ({ ...historical, name: `pregnancy-${pregnancy}`, weight: 24, decay: 1, pregnancy, recovery: 3 })),
  ...[
    { name: 'paid-recovery-4', birth: 4, basicBirth: 6, restWeight: 5 },
    { name: 'basic-birth-5', birth: 4, basicBirth: 5, restWeight: 5 },
    { name: 'paid-birth-3', birth: 3, basicBirth: 6, restWeight: 5 },
    { name: 'paid-birth-3.5', birth: 3.5, basicBirth: 6, restWeight: 5 },
    { name: 'rest-8', birth: 3.5, basicBirth: 6, restWeight: 8 },
    { name: 'rest-12', birth: 3.5, basicBirth: 6, restWeight: 12 },
  ].map(c => ({ weight: 24, decay: 1, pregnancy: 16, recovery: 3, paidRecovery: 4, ...c })),
] : [{ name: 'current' }];
const report = [];
for (const candidate of candidates) {
  events.forEach((e, i) => Object.assign(e, structuredClone(original[i]))); act2Rules.favorDecay = baseDecay;
  if (values.sweep || values.birth) {
    events.find(e => e.id === 2035).weight = candidate.weight; act2Rules.favorDecay = candidate.decay;
    events.find(e => e.id === 2036).weight = candidate.pregnancy;
    for (const kind of ['success', 'partial', 'failure']) events.find(e => e.id === 2007).choices[0][kind].effect.VIT = candidate.recovery;
    if (candidate.paidRecovery !== undefined) for (const kind of ['success', 'partial', 'failure']) {
      const effect = events.find(e => e.id === 2007).choices[2][kind].effect;
      if (candidate.paidRecovery) effect.VIT = candidate.paidRecovery; else delete effect.VIT;
    }
    if (candidate.birth) events.find(e => e.id === 2038).choices[1].check.difficulty = candidate.birth;
    if (candidate.basicBirth) events.find(e => e.id === 2038).choices[0].check.difficulty = candidate.basicBirth;
    if (candidate.restWeight) events.find(e => e.id === 2007).weight = candidate.restWeight;
  }
  const results = (values.policy ? [values.policy] : values.risks ? ['risky', 'risky_low'] : ['mixed', 'favor', 'care', 'charm', 'power']).map(policy => simulate(Number(values.seeds), policy, !values.full));
  report.push({ candidate, results });
  console.log(candidate.name, results.map(r => `${r.policy}:高位${r.highRank},活产${r.liveBirths}/${r.attempts},FAV${r.peakFavor},出口${JSON.stringify(r.exits)}`).join(' | '));
}
if (values.output) await writeFile(values.output, JSON.stringify(report, null, 2));
