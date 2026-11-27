#!/usr/bin/env python3
"""
参数扫描：系统性地找出使「成功率≈50% / 死亡率≈10%」的数值组合
============================================================
不是手调，而是网格扫描 分配点 × V基准 × D缩放 × REP系数，
每个组合跑 N 局，用目标函数打分，输出最优点。
"""

import itertools
import sys
from collections import Counter
from statistics import mean

sys.path.insert(0, r"D:\workspace\coding\games\sim")
import act1_sim as m


def evaluate(alloc, v_base, d_scale, rep_scale, rumor_w=10, death="narrative", N=120):
    """跑一个参数组合，返回指标"""
    name = f"_tmp"
    m.SCHEMES[name] = dict(
        desc="", alloc=alloc, d_scale=d_scale, hidden_mod=False,
        rep_scale=rep_scale, rumor_w=rumor_w, v_base=v_base, death=death,
    )
    rs = []
    for o in m.ORIGINS:
        for s in ["random", "balanced", "focused"]:
            for _ in range(N):
                rs.append(m.simulate(o, s, name))

    cnt = Counter()
    for r in rs:
        for lg in r["log"]:
            cnt[lg["res"]] += 1
    tot = sum(cnt.values()) or 1

    return {
        "alloc": alloc, "v_base": v_base, "d_scale": d_scale,
        "rep_scale": rep_scale,
        "death": sum(r["dead"] for r in rs) / len(rs),
        "rep": mean([r["final"]["REP"] for r in rs]),
        "S": cnt["S"] / tot, "P": cnt["P"] / tot, "F": cnt["F"] / tot,
        "e1042": sum(r["got_1042"] for r in rs) / len(rs),
        "e1070": sum(r["got_1070"] for r in rs) / len(rs),
        "steps": mean([r["steps_run"] for r in rs]),
    }


def score(r):
    """目标：S 45-55% / F 20-32% / 死亡 6-14% / REP 40-65 / E1042 45-75%"""
    s = 0.0
    # 成功率（最重要）
    s += 40 * max(0, 1 - abs(r["S"] - 0.50) / 0.25)
    # 失败率
    s += 25 * max(0, 1 - abs(r["F"] - 0.26) / 0.20)
    # 死亡率
    s += 25 * max(0, 1 - abs(r["death"] - 0.10) / 0.12)
    # REP
    s += 15 * max(0, 1 - abs(r["rep"] - 52) / 30)
    # E1042
    s += 15 * max(0, 1 - abs(r["e1042"] - 0.60) / 0.35)
    # 硬约束
    if r["death"] > 0.25: s -= 30
    if r["S"] > 0.75: s -= 40
    if r["rep"] < 20: s -= 20
    return s


def main():
    allocs = sorted(set([16, 18, 20, m.DEFAULT_ALLOC_POINTS, 22, 24, 26, 28, 30]))
    v_bases = [0, 1, 2, 3]
    d_scales = [1.0, 1.15, 1.3, 1.45]
    rep_scales = [0.6, 0.7, 0.8, 1.0]

    results = []
    combos = list(itertools.product(allocs, v_bases, d_scales, rep_scales))
    total = len(combos)
    print("当前联合目标见 act1_sim.PLAYTEST_TARGETS；以下评分沿用历史目标，不作为默认分配点决策依据。")
    print(f"扫描 {total} 个组合 × 1440 局 = {total*1440} 局模拟\n")

    for i, (a, vb, ds, rp) in enumerate(combos):
        r = evaluate(a, vb, ds, rp, N=120)
        r["score"] = score(r)
        results.append(r)
        if (i + 1) % 32 == 0:
            print(f"  进度 {i+1}/{total}  当前最优 {max(x['score'] for x in results):.1f}")

    results.sort(key=lambda x: -x["score"])

    print("\n" + "=" * 100)
    print("目标：成功率≈50% / 失败率≈26% / 死亡率≈10% / REP≈52 / E1042≈60%")
    print("=" * 100)
    print(f"{'分配':>4} {'Vbase':>6} {'D缩放':>6} {'REP':>5} | "
          f"{'成功率':>7} {'惨胜':>6} {'失败':>6} {'死亡率':>7} {'平均REP':>8} "
          f"{'E1042':>7} {'E1070':>7} {'步数':>5} {'评分':>7}")
    print("-" * 100)
    for r in results[:20]:
        print(f"{r['alloc']:>4} {r['v_base']:>6} {r['d_scale']:>6.2f} {r['rep_scale']:>5.1f} | "
              f"{r['S']:>6.0%} {r['P']:>6.0%} {r['F']:>6.0%} {r['death']:>7.1%} "
              f"{r['rep']:>8.0f} {r['e1042']:>7.0%} {r['e1070']:>7.0%} "
              f"{r['steps']:>5.1f} {r['score']:>7.1f}")

    print("\n" + "=" * 100)
    best = results[0]
    print(f"最优：分配 {best['alloc']} 点 / V基准 +{best['v_base']} / "
          f"D×{best['d_scale']} / REP×{best['rep_scale']}")
    print(f"  → 成功 {best['S']:.0%} / 惨胜 {best['P']:.0%} / 失败 {best['F']:.0%}")
    print(f"  → 死亡率 {best['death']:.1%} / 平均REP {best['rep']:.0f} / "
          f"E1042 {best['e1042']:.0%} / E1070 {best['e1070']:.0%}")

    # 对比：原设定
    orig = evaluate(18, 0, 1.0, 1.0, rumor_w=3, death="strict", N=300)
    print(f"\n原设定（严格死亡口径）：成功 {orig['S']:.0%} / 失败 {orig['F']:.0%} / "
          f"死亡率 {orig['death']:.0%} / REP {orig['rep']:.0f}")

    with open(r"D:\workspace\coding\games\sim\sweep_result.txt", "w", encoding="utf-8") as f:
        f.write("参数扫描结果\n")
        f.write("=" * 90 + "\n")
        f.write(f"{'分配':>4} {'Vbase':>6} {'D缩放':>6} {'REPx':>5} | "
                f"{'成功率':>7} {'惨胜':>6} {'失败':>6} {'死亡率':>7} {'REP':>6} "
                f"{'E1042':>7} {'E1070':>7} {'评分':>7}\n")
        for r in results[:40]:
            f.write(f"{r['alloc']:>4} {r['v_base']:>6} {r['d_scale']:>6.2f} {r['rep_scale']:>5.1f} | "
                    f"{r['S']:>6.0%} {r['P']:>6.0%} {r['F']:>6.0%} {r['death']:>7.1%} "
                    f"{r['rep']:>6.0f} {r['e1042']:>7.0%} {r['e1070']:>7.0%} {r['score']:>7.1f}\n")


if __name__ == "__main__":
    main()
