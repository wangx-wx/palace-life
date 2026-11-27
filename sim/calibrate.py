#!/usr/bin/env python3
"""固定 21 点验证试玩规则，比较死亡门槛与事件频率，不修改正式配置。"""

import copy
import json
from collections import Counter
from pathlib import Path
from statistics import mean

import act1_sim as sim


def summarize(runs):
    checked = Counter(log['res'] for run in runs for log in run['log'] if log['V'] is not None)
    total = sum(checked.values())
    reps = [run['final']['REP'] for run in runs]
    return {
        'games': len(runs), 'death_rate': mean(run['dead'] for run in runs),
        'checked_success_rate': checked['S'] / total,
        'checked_partial_rate': checked['P'] / total,
        'checked_failure_rate': checked['F'] / total,
        'rep_mean': mean(reps), 'rep_p10': sim.q(reps, 0.10),
        'rep_p50': sim.q(reps, 0.50), 'rep_p90': sim.q(reps, 0.90),
        'rumor_full_rate': mean(run['rumor'] >= 3 for run in runs),
        'e1042_rate': mean(run['got_1042'] for run in runs),
        'e1060_rate': mean(run['got_1060'] for run in runs),
    }


def audit(runs):
    causes = Counter()
    witnesses = {}
    for run in runs:
        prior_flags = set()
        last_seen = {}
        for log in run['log']:
            if log['event'] in last_seen:
                assert log['step'] - last_seen[log['event']] >= sim.REPEAT_COOLDOWN
            last_seen[log['event']] = log['step']
            if log['dead']:
                choice, prior, punishment, threshold, cause = sim.FATAL_TABLE[log['event']]
                assert log['res'] == 'F' and log['choice'] == choice
                assert prior in prior_flags and punishment in log['flags']
                assert log['REP'] <= threshold
                causes[cause] += 1
                witnesses.setdefault(cause, {'seed': run['seed'], 'origin': run['origin'],
                                            'strategy': run['strategy'], 'log': run['log']})
            prior_flags = set(log['flags'])
    assert sum(causes.values()) == sum(run['dead'] for run in runs)
    return dict(causes), witnesses


def main():
    samples = 1000
    seed_base = 20261115
    original_events = sim.E
    original_deaths = sim.FATAL_TABLE
    cases = [('当前试玩规则', 0, 6, True), ('死亡门槛降低10', -10, 6, True),
             ('死亡门槛提高10', 10, 6, True), ('攒钱事件权重5', 0, 5, True),
             ('仅一个流言来源', 0, 6, False)]
    results = {}
    try:
        for name, threshold_delta, money_weight, second_source in cases:
            sim.E = copy.deepcopy(original_events)
            if not second_source:
                sim.E = [event for event in sim.E if event['id'] != 1025]
            next(event for event in sim.E if event['id'] == 1042)['weight'] = money_weight
            sim.FATAL_TABLE = {event: (*rule[:3], rule[3] + threshold_delta, rule[4])
                               for event, rule in original_deaths.items()}
            rules = copy.deepcopy(sim.SCHEMES['FINAL_修法2'])
            sim.SCHEMES['_calibration'] = rules
            runs = []
            for oi, origin in enumerate(sim.ORIGINS):
                for si, strategy in enumerate(('random', 'balanced', 'focused')):
                    for index in range(samples):
                        seed = seed_base + (oi * 3 + si) * samples + index
                        run = sim.simulate(origin, strategy, '_calibration', seed=seed)
                        run['seed'] = seed
                        runs.append(run)
            causes, witnesses = audit(runs)
            results[name] = {
                'configuration': rules, 'death_rules': sim.FATAL_TABLE,
                'events': [{'id': event['id'], 'weight': event['weight'], 'once': event['once']} for event in sim.E],
                'overall': summarize(runs), 'death_causes': causes, 'witnesses': witnesses,
                'by_strategy': {s: summarize([r for r in runs if r['strategy'] == s])
                                for s in ('random', 'balanced', 'focused')},
                'by_origin': {o: summarize([r for r in runs if r['origin'] == o]) for o in sim.ORIGINS},
            }
    finally:
        sim.E = original_events
        sim.FATAL_TABLE = original_deaths
        sim.SCHEMES.pop('_calibration', None)

    output = Path(__file__).resolve().parent
    current_metrics = results['当前试玩规则']['overall']
    acceptance_passed = all(low <= current_metrics[key] <= high
                            for key, (low, high) in sim.PLAYTEST_TARGETS.items())
    payload = {'seed_base': seed_base, 'samples_per_origin_strategy': samples,
               'rep_bounds': [sim.REP_MIN, sim.REP_MAX], 'targets': sim.PLAYTEST_TARGETS,
               'acceptance_passed': acceptance_passed, 'cases': results}
    (output / 'calibration.json').write_text(json.dumps(payload, ensure_ascii=False, indent=2) + '\n')
    lines = ['# 第一幕试玩规则验证 · 2026-11-15', '',
             '固定 21 点，每方案 12,000 局，共 60,000 局；种子基数 20261115。',
             '复现：`python3 -B sim/calibrate.py`。采纳前的 84,000 局候选记录见 [规则校准-草案记录.md](规则校准-草案记录.md)。', '',
             'V 基准 +1、D×1.15、REP×0.7；默认流言权重15+10、攒钱权重6。成功率仅统计有检定的选项。', '',
             '| 方案 | 死亡率 | 检定成功 | 惨胜 | 失败 | REP均值 | REP P10/P50/P90 | 流言集齐 | E1042 |',
             '|---|---|---|---|---|---|---|---|---|']
    for name, result in results.items():
        m = result['overall']
        lines.append(f"| {name} | {m['death_rate']:.2%} | {m['checked_success_rate']:.1%} | {m['checked_partial_rate']:.1%} | "
                     f"{m['checked_failure_rate']:.1%} | {m['rep_mean']:.1f} | {m['rep_p10']}/{m['rep_p50']}/{m['rep_p90']} | "
                     f"{m['rumor_full_rate']:.2%} | {m['e1042_rate']:.1%} |")
    current = results['当前试玩规则']
    lines += ['', '## 联合验收', '', '| 指标 | 试玩目标 | 实测 | 结果 |', '|---|---|---|---|']
    for key, (low, high) in sim.PLAYTEST_TARGETS.items():
        value = current['overall'][key]
        goal = f'{low}～{high}' if key == 'rep_p50' else f'{low:.0%}～{high:.0%}'
        actual = str(value) if key == 'rep_p50' else f'{value:.2%}'
        lines.append(f"| {key} | {goal} | {actual} | {'通过' if low <= value <= high else '未通过'} |")
    lines += ['', '## 按策略', '', '| 策略 | 死亡率 | REP均值 | REP P10/P50/P90 |', '|---|---|---|---|']
    for strategy, m in current['by_strategy'].items():
        lines.append(f"| {strategy} | {m['death_rate']:.2%} | {m['rep_mean']:.1f} | {m['rep_p10']}/{m['rep_p50']}/{m['rep_p90']} |")
    lines += ['', '## 死亡路径与限制', '',
              '- E1011/E1041可再次出现，间隔至少5个季度；流程回归测试覆盖第一次经历到第二次致命失败。',
              '- 所有模拟死亡逐局核查：事件前有前科、本次失败且命中对应处罚、结算后人缘达门槛；重复事件均检查冷却。',
              f"- 当前配置观测死因：{json.dumps(current['death_causes'], ensure_ascii=False)}；完整见证轨迹与分出身统计保存在 `sim/calibration.json`。",
              '- 第一幕死亡率只设上限5%，不设最低死亡配额；没有前科、负人缘、成功或惨胜均不能单独致死。',
              '- 人缘范围−100～100，混合策略的终局中位数目标−10～10；不要求每种出身或加点方式都达到正人缘。',
              '- 数字是试玩验收口径，试玩后可再调；模拟仍是三档检定、简化天赋与策略，不替代正式四档引擎及真人试玩。', '']
    (output.parent / 'docs' / '规则校准.md').write_text('\n'.join(lines))
    for name, result in results.items():
        print(name, json.dumps(result['overall'], ensure_ascii=False), result['death_causes'])
    if not acceptance_passed:
        raise SystemExit('当前试玩规则未通过联合验收，详见规则校准.md。')


if __name__ == '__main__':
    main()
