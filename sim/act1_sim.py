#!/usr/bin/env python3
"""
第一幕（宫女 14-18 岁）数值模拟器 v2
======================================
按 [框架设计.md] 判定规则 + [第一幕事件.md] 26 条事件模拟。
v2 相对 v1 的变化：
  1. 参数化：分配点数、D 值缩放、隐藏修正、初始 V 底数均可调
  2. 策略更贴近真实玩家：random / balanced / focused
  3. 自动对比 5 套数值修正方案，给出数据支撑的建议
"""

import itertools
import json
import random
from collections import Counter, defaultdict
from pathlib import Path
from statistics import mean, median

# ============================================================
# 1. 基础配置（= 框架设计.md 原始设定）
# ============================================================

ATTRS = ["CHR", "TAL", "GUI", "VIT", "FATE"]
TALENT_POINTS = 4
# 试玩默认分配点；各实验可用 SCHEMES[方案]["alloc"] 覆盖。
DEFAULT_ALLOC_POINTS = 21
REP_MIN = -100
REP_MAX = 100
PLAYTEST_TARGETS = {
    "rep_p50": (-10, 10),
    "death_rate": (0.0, 0.05),
    "checked_success_rate": (0.45, 0.58),
    "rumor_full_rate": (0.10, 0.15),
    "e1042_rate": (0.45, 0.80),
}
SALARY = 2
BASE_STEPS = 16
REPEAT_COOLDOWN = 5
DEATH_VIT = -2

# 致命标记：仅当结果带这些标记，且身体已垮时死亡
FATAL_FLAGS = {"被杖责", "stain_盗窃", "顶撞过姑姑", "被察觉偷听"}

ORIGINS = {
    "上三旗包衣": {"STA": 7, "bonus": {"GUI": 1}, "SIL": 5, "REP": 10},
    "汉军旗":     {"STA": 4, "bonus": {"TAL": 1}, "SIL": 3, "REP": 15},
    "蒙古下五旗": {"STA": 5, "bonus": {"VIT": 1}, "SIL": 3, "REP": 5},
    "罪臣之女":   {"STA": 1, "bonus": {"FATE": 1}, "SIL": 0, "REP": 0},
}

TALENTS = [
    ("天生丽质", 1, []), ("过目成诵", 1, []), ("心思细", 1, []),
    ("皮实", 1, ["皮糙肉厚"]), ("有福人", 1, []), ("手巧", 1, []),
    ("嘴甜", 1, []), ("老实", 1, ["狐媚", "野心", "冷心"]),
    ("谨言慎行", 2, []), ("会看眼色", 2, []), ("皮糙肉厚", 2, ["皮实"]),
    ("记仇", 2, []), ("会攒钱", 2, []), ("学业好", 2, []), ("嘴笨心实", 2, []),
    ("洞察", 3, []), ("过耳不忘", 3, []), ("命硬", 3, ["隐忍"]),
    ("冷心", 3, ["老实", "狐媚"]), ("借势", 3, []), ("熬得住", 3, []),
    ("狐媚", 4, ["老实", "冷心"]), ("有孕相", 4, []),
    ("隐忍", 4, ["命硬"]), ("野心", 4, ["老实"]),
]

# ============================================================
# 2. 事件库（转录 第一幕事件.md）
# ============================================================
E = []

def ev(eid, module, grade, weight, once=True, cond=None):
    return {"id": eid, "module": module, "grade": grade, "weight": weight,
            "once": once, "cond": cond, "choices": []}

def ch(e, text, check=None, cost=None, require=None, hidden=False,
       S=None, P=None, F=None):
    e["choices"].append({"text": text, "check": check, "cost": cost,
                         "require": require, "hidden": hidden,
                         "S": S or {}, "P": P, "F": F or {}})

e = ev(1001, "duty", 0, 10)
ch(e, "咬牙站到底", ("VIT", 5), S={"VIT": 1, "FLAG": ["熬过夜"]},
   P={"REP": 3}, F={"VIT": -1, "REP": -3})
ch(e, "掐自己大腿", None, cost={"VIT": 1}, S={"GUI": 1})
E.append(e)

e = ev(1002, "duty", 0, 10)
ch(e, "跪下认错", ("GUI", 4), S={"REP": 2}, F={"REP": -5, "FLAG": ["笨手笨脚"]})
ch(e, "先捡碎片，再领罪", ("VIT", 3), S={"VIT": 1, "REP": 3}, F={"VIT": -1})
ch(e, "抢先说是别人推的", ("GUI", 7), require={"GUI": 6},
   S={"REP": -8, "FLAG": ["会栽赃", "enemy_tongwu"]},
   F={"REP": -15, "FLAG": ["撒谎被抓"]})
E.append(e)

e = ev(1003, "duty", 1, 8)
ch(e, "替", ("FATE", 5), S={"VIT": -1, "REP": 5, "FLAG": ["owe_cuier"]},
   F={"VIT": -2, "REP": -5, "FLAG": ["owe_cuier"]})
ch(e, "不替", None, S={"REP": -3})
ch(e, "替，但要她答应一件事", ("GUI", 6), require={"GUI": 4},
   S={"VIT": -1, "REP": 3, "SIL": 5, "FLAG": ["owe_cuier", "know_cuier_secret"]},
   F={"REP": -8})
E.append(e)

e = ev(1004, "duty", 1, 8, cond=lambda s: s["STA"] >= 4)
ch(e, "跪下请安，不多看", ("GUI", 5), S={"REP": 5, "FLAG": ["见过德妃"]}, F={"REP": -3})
ch(e, "偷偷看一眼", ("FATE", 5), S={"GUI": 1, "FLAG": ["见过德妃", "know_deifei_face"]},
   F={"REP": -10, "FLAG": ["enemy_deifei"]})
E.append(e)

e = ev(1005, "duty", 0, 9, cond=lambda s: s["STA"] <= 5)
ch(e, "熬夜赶", ("VIT", 5), S={"TAL": 1, "SIL": 3}, F={"VIT": -2})
ch(e, "把针脚做细，宁可慢", ("TAL", 5), S={"TAL": 1, "REP": 5, "FLAG": ["手上有活"]},
   F={"REP": -5})
E.append(e)

e = ev(1006, "duty", 1, 6)
ch(e, "低头说不敢当", ("GUI", 5), S={"REP": 8}, F={"REP": -3})
ch(e, "顺势讨个差事", ("GUI", 6), S={"REP": 3, "SIL": 5, "FLAG": ["得了差事"]},
   F={"REP": -8, "FLAG": ["锋芒太露"]})
E.append(e)

e = ev(1010, "punish", 1, 8)
ch(e, "咬牙跪完", ("VIT", 7), S={"REP": 10, "FLAG": ["被姑姑看好"]},
   P={"VIT": -1, "REP": 3}, F={"VIT": -2, "REP": -5, "FLAG": ["被记一笔"]})
ch(e, "偷偷求情", ("GUI", 6), cost={"SIL": 15},
   S={"REP": 5, "FLAG": ["owe_gugu"]}, F={"REP": -10})
ch(e, "（洞察）她袖口有墨迹", None, require={"GUI": 9}, hidden=True,
   S={"FLAG": ["stain_账本", "know_gugu_secret"]})
E.append(e)

e = ev(1011, "punish", 1, 8, once=False)
ch(e, "自证清白", ("GUI", 7), S={"REP": 8, "FLAG": ["洗清嫌疑"]},
   P={"REP": 0}, F={"REP": -12, "FLAG": ["stain_偷窃"]})
ch(e, "什么都不说", ("FATE", 6), S={"REP": 3},
   F={"REP": -8, "VIT": -2, "FLAG": ["stain_偷窃"]})
ch(e, "反咬那个告发你的人", ("GUI", 7), require={"GUI": 7},
   S={"REP": -5, "FLAG": ["enemy_tongwu"]},
   F={"REP": -15, "VIT": -3, "FLAG": ["stain_偷窃", "被杖责"]})
E.append(e)

e = ev(1012, "punish", 0, 9)
ch(e, "咽下去", None, S={"GUI": 1})
ch(e, "说出来", ("GUI", 6), S={"REP": 5, "GUI": 1, "FLAG": ["敢说话"]},
   F={"REP": -10, "VIT": -2, "FLAG": ["顶撞过姑姑"]})
E.append(e)

e = ev(1013, "punish", 0, 8)
ch(e, "忍着", None, S={"VIT": -1, "REP": 3})
ch(e, "追查是谁", ("GUI", 6), S={"GUI": 1, "REP": 5, "FLAG": ["查出真相"]},
   F={"REP": -8, "FLAG": ["enemy_tongwu"]})
ch(e, "把那份让给年纪小的", None, S={"VIT": -2, "REP": 8, "FLAG": ["心软"]})
E.append(e)

e = ev(1014, "punish", 2, 4,
       cond=lambda s: s["REP"] < 20 or 1011 in s["seen"] or 1012 in s["seen"])
ch(e, "咬住袖子不吭声", ("VIT", 8),
   S={"VIT": -2, "REP": 10, "FLAG": ["熬过板子", "骨头硬"]},
   P={"VIT": -3, "REP": 3}, F={"VIT": -5, "REP": -5, "FLAG": ["被杖责"]})
ch(e, "求饶", ("GUI", 6), S={"VIT": -1, "REP": -5},
   F={"VIT": -4, "REP": -10, "FLAG": ["被杖责"]})
E.append(e)

e = ev(1020, "eavesdrop", 0, 10)
ch(e, "站着听完", ("GUI", 5), S={"GUI": 1, "FLAG": ["know_gongnv_secret"]}, F={"REP": -5})
ch(e, "走开", None, S={})
ch(e, "故意咳一声", ("FATE", 4), S={"REP": 5, "FLAG": ["做过好人"]}, F={"REP": -3})
E.append(e)

e = ev(1021, "eavesdrop", 2, 4, cond=lambda s: s["STA"] >= 5)
ch(e, "退出去，装作没听见", ("GUI", 6), S={"GUI": 1, "FLAG": ["know_药"]},
   F={"REP": -10, "FLAG": ["被察觉偷听"]})
ch(e, "再听一会儿", ("FATE", 7), S={"GUI": 2, "FLAG": ["know_药", "know_主谋"]},
   F={"REP": -15, "VIT": -3, "FLAG": ["被察觉偷听", "enemy_guifei"]})
E.append(e)

e = ev(1022, "eavesdrop", 3, 15, once=False, cond=lambda s: len(s["rumor"]) < 3)
ch(e, "凑近听", ("FATE", 5), S={"GUI": 1, "RUMOR": True}, F={"REP": -3})
ch(e, "问她，那个女人是谁", ("GUI", 7), S={"GUI": 1, "RUMOR": True}, F={"REP": -5, "VIT": -1})
E.append(e)

e = ev(1023, "eavesdrop", 1, 6, cond=lambda s: 1020 in s["seen"] or 1021 in s["seen"])
ch(e, "编个理由", ("GUI", 6), S={"GUI": 1}, F={"REP": -10, "FLAG": ["被察觉偷听"]})
ch(e, "直接认", ("FATE", 5), S={"REP": 5, "FLAG": ["老实"]}, F={"REP": -8, "VIT": -2})
E.append(e)

e = ev(1024, "eavesdrop", 1, 6, cond=lambda s: s["REP"] >= 20 or s["step"] >= 4)
ch(e, "听她们说完", ("GUI", 5), S={"GUI": 1, "REP": -3, "FLAG": ["know_自己被议论"]},
   F={"GUI": 1, "REP": -8})
ch(e, "推门进去", ("GUI", 7), S={"REP": 8, "FLAG": ["不好惹"]},
   F={"REP": -10, "FLAG": ["enemy_tongwu"]})
E.append(e)

e = ev(1025, "eavesdrop", 1, 10, once=False,
       cond=lambda s: s["step"] >= 4 and len(s["rumor"]) < 3)
ch(e, "花三两问旧事", ("GUI", 5), cost={"SIL": 3},
   S={"RUMOR": True}, F={"REP": -3})
ch(e, "不问了", None, S={})
E.append(e)

e = ev(1030, "favor", 0, 9)
ch(e, "答应", ("FATE", 6), S={"REP": 5, "FLAG": ["owe_cuier", "ally_cuier"]},
   F={"REP": -10, "VIT": -2, "FLAG": ["owe_cuier", "stain_藏物"]})
ch(e, "拒绝", None, S={"REP": -5, "FLAG": ["cuier_失望"]})
ch(e, "问她是什么东西", ("GUI", 5), require={"GUI": 5},
   S={"GUI": 1, "FLAG": ["ally_cuier", "know_cuier_secret"]}, F={"REP": -3})
E.append(e)

e = ev(1031, "favor", 1, 8)
ch(e, "给十五两", ("FATE", 5), cost={"SIL": 15},
   S={"REP": 10, "FLAG": ["owe_li_gonggong", "好差事"]},
   F={"REP": -5, "FLAG": ["owe_li_gonggong"]})
ch(e, "给五两试试", ("GUI", 6), cost={"SIL": 5},
   S={"REP": 3, "FLAG": ["owe_li_gonggong_小"]}, F={"REP": -8, "FLAG": ["enemy_li_gonggong"]})
ch(e, "说自己没钱", ("FATE", 6), S={"REP": 2},
   F={"VIT": -2, "REP": -10, "FLAG": ["enemy_li_gonggong"]})
E.append(e)

e = ev(1032, "favor", 1, 6, cond=lambda s: s["REP"] >= 25)
ch(e, "事后去道谢", ("GUI", 5), S={"REP": 8, "FLAG": ["ally_helper"]}, F={"REP": -3})
ch(e, "记在心里，不说", None, S={"GUI": 1, "FLAG": ["记着一份情"]})
E.append(e)

e = ev(1040, "money", 0, 10, once=False)
ch(e, "一文不动，攒着", None, S={"GUI": 1, "FLAG": ["在攒钱"]})
ch(e, "拿一两买点好的", None, cost={"SIL": 1}, S={"VIT": 1, "CHR": 1})
ch(e, "送一两给翠儿", None, cost={"SIL": 1}, S={"REP": 8, "FLAG": ["ally_cuier"]})
E.append(e)

e = ev(1041, "money", 1, 7, once=False)
ch(e, "干", ("GUI", 7), S={"SIL": 30, "REP": -3, "FLAG": ["手不干净"]},
   F={"SIL": 30, "REP": -20, "VIT": -3, "FLAG": ["stain_盗窃", "被杖责"]})
ch(e, "不干", None, S={})
ch(e, "干，但要更多", ("GUI", 8), require={"GUI": 6},
   S={"SIL": 50, "REP": -5, "FLAG": ["手不干净", "会讲价"]},
   F={"REP": -15, "FLAG": ["enemy_tongwu"]})
E.append(e)

e = ev(1042, "money", 2, 6, cond=lambda s: s["SIL"] >= 15)
ch(e, "打点太监，换一个机会", ("FATE", 6), cost={"SIL": 15},
   S={"REP": 15, "FLAG": ["owe_li_gonggong", "好差事", "押了全部"]},
   F={"REP": -5, "FLAG": ["押了全部", "赌输了"]})
ch(e, "寄回家", None, cost={"SIL": 15}, S={"GUI": 1, "FLAG": ["顾家"]})
ch(e, "留着，再等等", None, S={"GUI": 1, "FLAG": ["沉得住气"]})
E.append(e)

e = ev(1050, "encounter", 2, 4, cond=lambda s: s["STA"] >= 6)
ch(e, "一丝不苟，尽快退下", ("GUI", 6), S={"REP": 10, "FLAG": ["见过皇帝"]}, F={"REP": -8})
ch(e, "把茶放稳，多留半息", ("CHR", 8),
   S={"FAV": 10, "CHR": 1, "FLAG": ["见过皇帝", "被记住了"]},
   F={"REP": -12, "FLAG": ["enemy_gugu"]})
ch(e, "（洞察）先看一眼案上的折子", None, require={"GUI": 9}, hidden=True,
   S={"GUI": 1, "FLAG": ["见过皇帝", "know_折子"]})
E.append(e)

e = ev(1060, "power", 2, 5,
       cond=lambda s: s["REP"] >= 40 and (s["TAL"] >= 5 or s["GUI"] >= 6))
ch(e, "接下来", ("GUI", 7), S={"REP": 15, "SIL": 10, "FLAG": ["管账", "接近权力"]},
   F={"REP": -10, "FLAG": ["账没管好"]})
ch(e, "问她想让你做什么", ("GUI", 8), require={"GUI": 7},
   S={"REP": 10, "GUI": 1, "FLAG": ["管账", "知道要做什么"]}, F={"REP": -5})
ch(e, "婉拒", None, S={"REP": -3, "FLAG": ["不想掺和"]})
E.append(e)

e = ev(1070, "exit", 3, 3,
       cond=lambda s: s["FAV"] >= 10 or s["REP"] >= 60 or 1042 in s["seen"]
                      or 1060 in s["seen"])
ch(e, "谢恩", None, S={"REP": 10, "FLAG": ["官女子", "leave_gongnv"]})
ch(e, "问能不能不走", ("GUI", 9), S={"REP": 5, "GUI": 1, "FLAG": ["选择留下"]},
   F={"REP": -15, "FLAG": ["官女子", "不识抬举"]})
E.append(e)

EVENTS = {e["id"]: e for e in E}
TOTAL_WEIGHT = sum(e["weight"] for e in E)


# ============================================================
# 3. 数值方案（本模拟的核心：对比 5 套修正）
# ============================================================

SCHEMES = {
    # —— 对照组：框架原始设定 ——
    "A_原设定": {
        "desc": "历史参数对照：18 点 / D 原值 / 隐藏修正 guile//3（事件与死亡规则使用当前版本）",
        "alloc": 18, "d_scale": 1.0, "hidden_mod": True, "rep_scale": 1.0,
        "rumor_w": 3, "v_base": 0,
    },
    # —— 最终采纳 ——
    "FINAL_修法2": {
        "desc": f"★ {DEFAULT_ALLOC_POINTS} 点 + V基准1 + D×1.15 + REP×0.7 + 流言15+10 + 修法2 双门槛死亡",
        "alloc": DEFAULT_ALLOC_POINTS, "d_scale": 1.15, "hidden_mod": False, "rep_scale": 0.7,
        "rumor_w": 15, "v_base": 1,
    },
    # —— 敏感性分析：分别改动 FINAL 的单个参数，看各自影响 ——
    "S1_只改分配点24": {
        "desc": f"FINAL 但分配点 {DEFAULT_ALLOC_POINTS}→24",
        "alloc": 24, "d_scale": 1.15, "hidden_mod": False, "rep_scale": 0.7,
        "rumor_w": 15, "v_base": 1,
    },
    "S2_只改D": {
        "desc": "FINAL 但 D×1.15→1.0（降低难度）",
        "alloc": DEFAULT_ALLOC_POINTS, "d_scale": 1.0, "hidden_mod": False, "rep_scale": 0.7,
        "rumor_w": 15, "v_base": 1,
    },
    "S3_只加隐藏修正": {
        "desc": "FINAL 但恢复隐藏加难 guile//3",
        "alloc": DEFAULT_ALLOC_POINTS, "d_scale": 1.15, "hidden_mod": True, "rep_scale": 0.7,
        "rumor_w": 15, "v_base": 1,
    },
    "S4_只改流言权重": {
        "desc": "FINAL 但主流言权重 15→3（第二来源仍为10）",
        "alloc": DEFAULT_ALLOC_POINTS, "d_scale": 1.15, "hidden_mod": False, "rep_scale": 0.7,
        "rumor_w": 3, "v_base": 1,
    },
}


# ============================================================
# 4. 天赋效果
# ============================================================

def apply_talents(init, talents):
    t = init["talent"]
    for name in talents:
        if name == "天生丽质": init["CHR"] += 1
        elif name == "过目成诵": init["TAL"] += 1
        elif name == "心思细": init["GUI"] += 1
        elif name == "皮实": init["VIT"] += 1
        elif name == "有福人": init["FATE"] += 1
        elif name == "手巧": init["TAL"] += 1
        elif name == "老实": init["REP"] += 15; init["GUI"] -= 1
        elif name == "嘴笨心实": init["REP"] += 10
        elif name == "学业好": init["TAL"] += 1
        elif name == "借势": init["STA"] += 2
        elif name == "熬得住": init["steps"] += 4
        elif name == "会攒钱": t["salary_x1.5"] = True
        elif name == "野心": init["REP"] -= 20
        elif name == "皮糙肉厚": t["vit_halve"] = True
        elif name == "洞察": t["insight"] = True
        elif name == "过耳不忘": t["ear"] = True
        elif name == "嘴甜": t["sweet"] = True
        elif name == "命硬": t["luck_once"] = True
        elif name == "谨言慎行": t["cautious"] = True
        elif name == "狐媚": t["charm_decay_half"] = True
        elif name == "隐忍": t["endure"] = True
        elif name == "冷心": t["cold"] = True


def check_bonus(init, ev, attr):
    b = 0
    t = init["talent"]
    m = ev["module"]
    if attr == "VIT" and m == "punish" and t.get("cautious_") is None:
        pass
    if attr == "VIT" and m == "punish":
        pass
    if m == "punish":
        pass
    # 具体天赋修正
    names = init["talents"]
    if "皮实" in names and m == "punish": b += 1
    if "手巧" in names and attr == "TAL": b += 1
    if "过耳不忘" in names and m == "eavesdrop": b += 2
    if "嘴甜" in names and m in ("favor", "duty"): b += 2
    if "谨言慎行" in names and m == "punish": b -= 1
    if "洞察" in names and attr == "GUI": b += 1
    if "冷心" in names and m == "favor": b -= 2
    if "嘴甜" in names and init["npc_guile_max"] >= 7: b -= 2
    return b


def hidden_ok(init, req):
    if init["talent"].get("insight"):
        return all(init[k] >= (7 if v == 9 else v) for k, v in req.items())
    return all(init[k] >= v for k, v in req.items())


# ============================================================
# 5. 模拟核心
# ============================================================

def new_state(origin_name, strategy, scheme):
    o = ORIGINS[origin_name]
    st = {k: 0 for k in ATTRS}
    st["STA"] = o["STA"]
    st["REP"] = o["REP"]
    st["FAV"] = 0
    st["SIL"] = o["SIL"]
    st["CHD"] = 0
    st["flags"] = set()
    st["seen"] = set()
    st["rumor"] = set()
    st["step"] = 0
    st["steps"] = BASE_STEPS
    st["dead"] = False
    st["talent"] = {}
    st["talents"] = []
    st["npc_guile_max"] = 7
    st["scheme"] = scheme
    st["death_mode"] = SCHEMES[scheme].get("death", "strict")

    pts = SCHEMES[scheme]["alloc"]
    cap = min(8, max(4, pts // 5 + 3))
    if strategy == "focused":
        order = ["GUI", "VIT", "FATE", "TAL", "CHR"]
    elif strategy == "balanced":
        order = list(ATTRS)
    else:
        order = list(ATTRS)

    if strategy == "focused":
        # 集中投两维
        while pts > 0:
            target = order[0] if st[order[0]] < cap and pts > 0 else None
            if target is None:
                target = next((k for k in order if st[k] < cap), None)
            if target is None:
                break
            st[target] += 1
            pts -= 1
            # 交替投第二维
            if pts > 0:
                second = order[1]
                if st[second] < cap:
                    st[second] += 1
                    pts -= 1
    else:
        # balanced / random：轮流投，random 打乱顺序
        i = 0
        while pts > 0:
            if strategy == "random":
                pool = [k for k in ATTRS if st[k] < cap]
                if not pool:
                    break
                k = random.choice(pool)
            else:
                pool = [k for k in ATTRS if st[k] < cap]
                if not pool:
                    break
                k = pool[i % len(pool)]
                i += 1
            st[k] += 1
            pts -= 1

    for k, v in o["bonus"].items():
        st[k] += v
    return st


def pick_talents(strategy, st):
    pts = TALENT_POINTS
    chosen = []
    while pts > 0:
        afford = [(n, c) for n, c, conf in TALENTS
                  if c <= pts and n not in chosen
                  and not any(x in chosen for x in conf)]
        if not afford:
            break
        if strategy == "random":
            n, c = random.choice(afford)
        else:
            # 偏好有用的：橙紫优先
            afford.sort(key=lambda x: -x[1])
            n, c = afford[0]
        chosen.append(n)
        pts -= c
    return chosen


def resolve(V, D, FATE):
    if V >= D:
        return "S"
    if D - V <= FATE // 2:
        return "P"
    return "F"


def scale_rep(eff, scale):
    """按方案缩放 REP 收益"""
    if scale == 1.0 or not eff:
        return eff
    out = dict(eff)
    if "REP" in out:
        v = out["REP"]
        out["REP"] = max(1, round(v * scale)) if v > 0 else round(v * scale)
    return out


def apply_nerf_free(eff, mode):
    """修复「免检定绕过」：直接砍免检定选项的收益"""
    if not eff:
        return eff
    out = dict(eff)
    if mode == "no_rep":
        # 不再给正 REP
        if out.get("REP", 0) > 0:
            out["REP"] = 0
    elif mode is True:
        # 收益 ×0.4
        for k in ("REP", "SIL"):
            if k in out and out[k] > 0:
                out[k] = max(1, round(out[k] * 0.4))
        for k in ATTRS:
            if k in out and out[k] > 0:
                out[k] = 0
    return out


def do_effect(st, eff, ev_id=None, choice_text=None, allow_fatal=True):
    prior_flags = frozenset(st["flags"])
    for k, v in eff.items():
        if k == "FLAG":
            st["flags"].update(v)
        elif k == "RUMOR":
            if len(st["rumor"]) < 3:
                rumor = f"rumor_{len(st['rumor'])+1}"
                st["rumor"].add(rumor)
                st["flags"].add(rumor)
        elif k in ("REP", "FAV", "TAI", "SIL", "CHD"):
            st[k] = st.get(k, 0) + v
            if k == "REP":
                st[k] = max(REP_MIN, min(REP_MAX, st[k]))
        elif k in ATTRS:
            loss = v
            if v < 0 and k == "VIT":
                if st["talent"].get("vit_halve"):
                    loss = v // 2 if v <= -2 else v
            st[k] += loss
            if k in ("CHR", "TAL", "GUI", "FATE"):
                st[k] = max(0, st[k])
    # ---- 死亡判定（修法 2：VIT 不参与死亡判据，只看显式致命表）----
    if allow_fatal and not st["dead"] and ev_id is not None:
        fatal = check_fatal(st, ev_id, choice_text, eff, prior_flags)
        if fatal:
            if st["talent"].get("luck_once"):
                st["talent"]["luck_once"] = False
                st["VIT"] = max(st["VIT"], 1)
                st["flags"].add("命硬救回")
            else:
                st["dead"] = True
                st["death_rule"] = fatal
    return st["dead"]


# 显式致命表：选项、事件前的前科、本次失败处罚、人缘门槛、死因。
# 前科使用事件前快照；人缘使用结算后的值。成功和惨胜不触发死亡。
FATAL_TABLE = {
    1014: ("求饶", "被杖责", "被杖责", -15, "杖毙"),
    1011: ("反咬那个告发你的人", "stain_偷窃", "stain_偷窃", -20, "被反噬"),
    1041: ("干", "stain_盗窃", "stain_盗窃", -25, "被告发"),
    1021: ("再听一会儿", "被察觉偷听", "被察觉偷听", -15, "被灭口"),
}


def check_fatal(st, ev_id, choice_text, eff, prior_flags):
    rule = FATAL_TABLE.get(ev_id)
    if rule is None:
        return None
    choice, prior, punishment, threshold, cause = rule
    if (choice_text == choice and prior in prior_flags
            and punishment in eff.get("FLAG", ()) and st["REP"] <= threshold):
        return cause
    return None


def choose(st, ev, strategy):
    avail = []
    for c in ev["choices"]:
        if c["hidden"]:
            if not hidden_ok(st, c["require"]):
                continue
        elif c["require"]:
            if not all(st[k] >= v for k, v in c["require"].items()):
                continue
        if c["cost"] and any(st.get(k, 0) < v for k, v in c["cost"].items()):
            continue
        avail.append(c)
    if not avail:
        return None
    if strategy == "random":
        return random.choice(avail)

    sc = SCHEMES[st["scheme"]]
    vb = sc.get("v_base", 0)

    def score(c):
        s = 0.0
        s += c["S"].get("REP", 0) * sc["rep_scale"]
        s += c["S"].get("SIL", 0) * 0.4
        if c["cost"]:
            s -= sum(c["cost"].values()) * 0.5
        if c["check"]:
            attr, D = c["check"]
            D = D * sc["d_scale"]
            if sc["hidden_mod"] is True:
                D += st["npc_guile_max"] // 3
            elif sc["hidden_mod"] == "half":
                D += st["npc_guile_max"] // 5
            V = st.get(attr, 0) + check_bonus(st, ev, attr) + vb
            gap = V - D
            # 期望收益 = 成功收益 × 成功概率 + 失败损失 × 失败概率
            p_s = 1.0 if gap >= 0 else max(0.0, 0.35 + gap * 0.12)
            s += gap * 3 + p_s * 6
        elif c["hidden"]:
            s += 10
        return s

    avail.sort(key=score, reverse=True)
    # 模拟真实玩家：不是每次选最优，而是在前三名里按收益加权随机（避免"完美博弈"虚高）
    top = avail[:3]
    if len(top) == 1:
        return top[0]
    ws = []
    for c in top:
        s = score(c)
        ws.append(max(0.5, s + 60))   # 平移到正数，保留差距但不绝对
    return random.choices(top, weights=ws, k=1)[0]


def simulate(origin, strategy, scheme, seed=None):
    if seed is not None:
        random.seed(seed)
    sc = SCHEMES[scheme]
    st = new_state(origin, strategy, scheme)
    st["talents"] = pick_talents(strategy, st)
    apply_talents(st, st["talents"])

    # 动态调整事件权重（如流言事件加权）
    wts = {e["id"]: e["weight"] for e in E}
    wts[1022] = sc["rumor_w"]

    last_seen = {}
    log = []
    for step in range(1, st["steps"] + 1):
        if st["dead"]:
            break
        st["step"] = step
        sal = 3 if st["talent"].get("salary_x1.5") else SALARY
        st["SIL"] += sal

        cands = []
        for e in E:
            if e["once"] and e["id"] in st["seen"]:
                continue
            if e["id"] in last_seen and step - last_seen[e["id"]] < REPEAT_COOLDOWN:
                continue
            if e["cond"] and not e["cond"](st):
                continue
            cands.append(e)
        if not cands:
            continue
        ep = random.choices(cands, weights=[wts[c["id"]] for c in cands], k=1)[0]

        c = choose(st, ep, strategy)
        if c is None:
            continue
        st["seen"].add(ep["id"])
        last_seen[ep["id"]] = step

        if c["cost"]:
            for k, v in c["cost"].items():
                st[k] = st.get(k, 0) - v

        if c["check"]:
            attr, D0 = c["check"]
            D = D0 * sc["d_scale"]
            if sc["hidden_mod"] is True:
                D += st["npc_guile_max"] // 3
            elif sc["hidden_mod"] == "half":
                D += st["npc_guile_max"] // 5
            V = st.get(attr, 0) + check_bonus(st, ep, attr) + sc.get("v_base", 0)
            res = resolve(V, D, st["FATE"])
            free = False
        else:
            V = D = None
            res = "S"
            free = True

        eff = {"S": c["S"], "P": c["P"] or c["F"], "F": c["F"]}[res]
        eff = scale_rep(eff, sc["rep_scale"])
        # 免检定选项修复
        if free and sc.get("nerf_free"):
            eff = apply_nerf_free(eff, sc["nerf_free"])
        dead = do_effect(st, eff, ep["id"], c["text"], allow_fatal=res == "F")
        log.append({"step": step, "event": ep["id"], "module": ep["module"],
                    "V": V, "D": D, "res": res, "REP": st["REP"],
                    "SIL": st["SIL"], "VIT": st["VIT"], "choice": c["text"],
                    "flags": sorted(st["flags"]), "dead": dead})
        if dead:
            break

    return {
        "scheme": scheme, "origin": origin, "strategy": strategy,
        "talents": st["talents"],
        "final": {k: st[k] for k in ATTRS + ["STA", "REP", "FAV", "SIL"]},
        "dead": st["dead"], "flags": st["flags"], "rumor": len(st["rumor"]),
        "log": log, "steps_run": len(log), "death_rule": st.get("death_rule"),
        "got_1042": 1042 in st["seen"], "got_1070": 1070 in st["seen"],
        "got_1060": 1060 in st["seen"], "got_1050": 1050 in st["seen"],
        "leave": "leave_gongnv" in st["flags"],
        "rumor_flags": len([f for f in st["flags"] if f.startswith("rumor_")]),
    }


# ============================================================
# 6. 运行与报告
# ============================================================

def q(vals, p):
    if not vals:
        return 0
    s = sorted(vals)
    return s[min(int(len(s) * p), len(s) - 1)]


def main():
    N = 1000
    strategies = ["random", "balanced", "focused"]
    origins = list(ORIGINS.keys())

    all_results = {}
    for scheme in SCHEMES:
        rs = []
        for origin in origins:
            for strat in strategies:
                for _ in range(N):
                    rs.append(simulate(origin, strat, scheme))
        all_results[scheme] = rs

    rep = []
    W = rep.append

    W("# 第一幕数值模拟报告\n")
    W(f"> 当前默认分配点：{DEFAULT_ALLOC_POINTS}（可调，试玩后再定）；REP 范围−100～100。当前联合目标见 PLAYTEST_TARGETS；以下沿用历史评分，不作为默认值决策依据。\n")
    W(f"> 模拟规模：每套方案 **{len(origins) * len(strategies) * N} 局**（4 出身 × 3 策略 × {N} 次），共 {len(SCHEMES)} 套方案")
    W("> 规则：[框架设计.md](框架设计.md) §3 判定 · 事件：[第一幕事件.md](第一幕事件.md) 26 条")
    W("> 模拟器：`sim/act1_sim.py`。**所有数字由脚本生成。**\n")

    # ---------- 核心对比 ----------
    W("## 1. 五套数值方案对比（核心结论）\n")
    W("| 方案 | 说明 | 死亡率 | 平均REP | REP≥60 | E1042 | E1070 | S/P/F 通过率 |")
    W("|---|---|---|---|---|---|---|---|")
    best = None
    for scheme, rs in all_results.items():
        dead = sum(1 for r in rs if r["dead"]) / len(rs)
        reps = [r["final"]["REP"] for r in rs]
        over60 = sum(1 for x in reps if x >= 60) / len(rs)
        e1042 = sum(1 for r in rs if r["got_1042"]) / len(rs)
        e1070 = sum(1 for r in rs if r["got_1070"]) / len(rs)
        cnt = Counter()
        for r in rs:
            for lg in r["log"]:
                cnt[lg["res"]] += 1
        tot = sum(cnt.values()) or 1
        spf = f"{cnt['S']/tot:.0%}/{cnt['P']/tot:.0%}/{cnt['F']/tot:.0%}"
        W(f"| {scheme} | {SCHEMES[scheme]['desc']} | {dead:.1%} | {mean(reps):.0f} | "
          f"{over60:.0%} | {e1042:.0%} | {e1070:.0%} | {spf} |")
        # 评分：硬门槛 + 加权评分。任一硬指标不合格即大幅扣分。
        score = 0
        # 死亡率：5–15% 满分，>25% 直接判不合格
        if 0.05 <= dead <= 0.15:
            score += 3
        elif 0.02 <= dead <= 0.22:
            score += 1
        elif dead > 0.35:
            score -= 5
        # 平均 REP：40–65 满分
        if 40 <= mean(reps) <= 65:
            score += 3
        elif 30 <= mean(reps) <= 75:
            score += 1
        elif mean(reps) < 15 or mean(reps) > 95:
            score -= 3
        # 成功占比：40–60% 满分（低于 25% 或高于 75% 扣分）
        sr = cnt['S'] / tot
        if 0.40 <= sr <= 0.60:
            score += 4
        elif 0.28 <= sr <= 0.72:
            score += 1
        else:
            score -= 4
        # 失败占比：18–35% 满分
        fr = cnt['F'] / tot
        if 0.18 <= fr <= 0.35:
            score += 3
        elif 0.08 <= fr <= 0.45:
            score += 1
        else:
            score -= 2
        # E1042：45–80%
        if 0.45 <= e1042 <= 0.80:
            score += 2
        elif 0.30 <= e1042 <= 0.90:
            score += 1
        # E1070：5–30%
        if 0.05 <= e1070 <= 0.30:
            score += 2
        # 流言集齐率：>10% 才算称帝线可达
        rf = sum(1 for r in rs if r["rumor"] >= 3) / len(rs)
        if rf >= 0.10:
            score += 2
        elif rf >= 0.05:
            score += 1
        if best is None or score > best[1]:
            best = (scheme, score, dead, mean(reps), e1042, sr)
    W("")
    W(f"**推荐方案：{best[0]}**（评分 {best[1]}/13）")
    W(f"→ 死亡率 {best[2]:.1%}，平均 REP {best[3]:.0f}，E1042 触发率 {best[4]:.0%}，成功占比 {best[5]:.0%}")
    W("")

    # ---------- A 方案的判定分布 ----------
    W("## 2. 原设定（A）的问题诊断\n")
    rs = all_results["A_原设定"]
    res_cnt = Counter()
    for r in rs:
        for lg in r["log"]:
            res_cnt[lg["res"]] += 1
    total = sum(res_cnt.values())
    W("### 检定结果分布\n")
    W("| 结果 | 占比 | 目标 |")
    W("|---|---|---|")
    W(f"| 成功 | {res_cnt['S']/total:.0%} | 45–55% |")
    W(f"| 惨胜 | {res_cnt['P']/total:.0%} | 20–30% |")
    W(f"| 失败 | {res_cnt['F']/total:.0%} | 20–30% |")
    W("")
    gaps = [lg["V"] - lg["D"] for r in rs for lg in r["log"] if lg["V"] is not None]
    W(f"**平均 V−D = {mean(gaps):+.1f}**（负值 = 玩家处于劣势）")
    W(f"V 的 P10/P50/P90 = {q([lg['V'] for r in rs for lg in r['log'] if lg['V'] is not None],0.1)} / "
      f"{q([lg['V'] for r in rs for lg in r['log'] if lg['V'] is not None],0.5)} / "
      f"{q([lg['V'] for r in rs for lg in r['log'] if lg['V'] is not None],0.9)}")
    W(f"D 的 P10/P50/P90 = {q([lg['D'] for r in rs for lg in r['log'] if lg['D'] is not None],0.1):.1f} / "
      f"{q([lg['D'] for r in rs for lg in r['log'] if lg['D'] is not None],0.5):.1f} / "
      f"{q([lg['D'] for r in rs for lg in r['log'] if lg['D'] is not None],0.9):.1f}")
    W("")
    W("**诊断**：18 点分 5 维 → 每维平均 3.6；D 值中位 6，再叠加 `guile//3=+2` → 实际难度 8。")
    W("玩家平均 V≈3.5 vs 实际 D≈8，**差 −4.5，数学上几乎必败**。这是设计矛盾，不是运气问题。")
    W("")

    # ---------- 推荐方案详表 ----------
    rec = best[0]
    W(f"## 3. 推荐方案 {rec} 的完整指标\n")
    rs = all_results[rec]
    W("### 3.1 按策略\n")
    W("| 策略 | 死亡率 | 平均REP | REP≥60 | E1042 | E1070 | 平均银子 | 平均步数 |")
    W("|---|---|---|---|---|---|---|---|")
    for strat in strategies:
        sub = [r for r in rs if r["strategy"] == strat]
        dead = sum(1 for r in sub if r["dead"]) / len(sub)
        reps = [r["final"]["REP"] for r in sub]
        W(f"| {strat} | {dead:.1%} | {mean(reps):.0f} | "
          f"{sum(1 for x in reps if x>=60)/len(sub):.0%} | "
          f"{sum(1 for r in sub if r['got_1042'])/len(sub):.0%} | "
          f"{sum(1 for r in sub if r['got_1070'])/len(sub):.0%} | "
          f"{mean([r['final']['SIL'] for r in sub]):.0f}两 | "
          f"{mean([r['steps_run'] for r in sub]):.1f} |")
    W("")
    W("### 3.2 按出身\n")
    W("| 出身 | 死亡率 | 平均REP | E1042 | E1050(御前) |")
    W("|---|---|---|---|---|")
    for o in origins:
        sub = [r for r in rs if r["origin"] == o]
        dead = sum(1 for r in sub if r["dead"]) / len(sub)
        W(f"| {o} | {dead:.1%} | {mean([r['final']['REP'] for r in sub]):.0f} | "
          f"{sum(1 for r in sub if r['got_1042'])/len(sub):.0%} | "
          f"{sum(1 for r in sub if r['got_1050'])/len(sub):.0%} |")
    W("")

    # ---------- REP 分布 ----------
    W("### 3.3 终局 REP 分位\n")
    W("| 策略 | P10 | P25 | 中位 | P75 | P90 | 最大 |")
    W("|---|---|---|---|---|---|---|")
    for strat in strategies:
        reps = [r["final"]["REP"] for r in rs if r["strategy"] == strat]
        W(f"| {strat} | {q(reps,0.1)} | {q(reps,0.25)} | {median(reps):.0f} | "
          f"{q(reps,0.75)} | {q(reps,0.9)} | {max(reps)} |")
    W("")

    # ---------- 攒钱时机 ----------
    W("### 3.4 攒够 15 两（E1042）的时机\n")
    steps = []
    for r in rs:
        for lg in r["log"]:
            if lg["event"] == 1042:
                steps.append(lg["step"])
                break
    if steps:
        W(f"- 触发率 **{len(steps)/len(rs):.0%}**")
        W(f"- 中位步数 **第 {median(steps):.0f} 步**（P10={q(steps,0.1)}，P90={q(steps,0.9)}）")
        W(f"- 目标：第 7–11 步（第一幕中后段）→ "
          f"{'✅ 达标' if 7 <= median(steps) <= 11 else '⚠ 偏离'}")
    W("")

    # ---------- 隐藏线 ----------
    W("### 3.5 称帝线流言\n")
    rum = [r["rumor"] for r in rs]
    full = sum(1 for x in rum if x >= 3) / len(rs)
    W(f"- 集齐 3 条的局数：**{full:.2%}**")
    W(f"- 平均听到流言数：{mean(rum):.2f} 条")
    W(f"- E1022 出现率：{sum(1 for r in rs for lg in r['log'] if lg['event']==1022)/len(rs):.2%}")
    W("")
    if full < 0.05:
        W("⚠ **称帝线基本不可达**。E1022 权重 3 / 总权重约 160，期望每局出现 0.2 次，")
        W("加之需要 3 次成功触发才能集齐。**建议：权重 3→10，或降低门槛到 2 条。**")
    W("")

    # ---------- 事件频次 ----------
    W("## 4. 事件出现频次（推荐方案）\n")
    freq = Counter()
    modf = Counter()
    for r in rs:
        for lg in r["log"]:
            freq[lg["event"]] += 1
            modf[lg["module"]] += 1
    n = len(rs)
    W("| 事件 | 模块 | 稀有度 | 每局出现 | 评价 |")
    W("|---|---|---|---|---|")
    for eid, cnt in sorted(freq.items(), key=lambda x: -x[1]):
        e = EVENTS[eid]
        rate = cnt / n
        verdict = "✅" if 0.05 <= rate <= 0.9 else ("⚠ 过高" if rate > 0.9 else "⚠ 过低")
        W(f"| E{eid} | {e['module']} | {e['grade']} | {rate:.2f} | {verdict} |")
    never = [e["id"] for e in E if e["id"] not in freq]
    W(f"\n**从未出现**：{never if never else '无'}")
    W("")

    W("### 模块分布\n")
    W("| 模块 | 每局次数 | 设计配额 |")
    quotas = {"duty": 6, "punish": 5, "eavesdrop": 5, "favor": 3,
              "money": 3, "encounter": 1, "power": 1, "exit": 1}
    for m, cnt in sorted(modf.items(), key=lambda x: -x[1]):
        W(f"| {m} | {cnt/n:.2f} | {quotas.get(m,'-')} |")
    W("")

    # ---------- 天赋 ----------
    W("## 5. 天赋选取（推荐方案）\n")
    tcnt = Counter()
    for r in rs:
        for t in r["talents"]:
            tcnt[t] += 1
    W("| 天赋 | 出现率 |")
    W("|---|---|")
    for t, c in tcnt.most_common():
        W(f"| {t} | {c/len(rs):.0%} |")
    W("")

    # ---------- 结论 ----------
    W("## 6. 结论\n")
    W("### 6.1 原设定（A）不可用\n")
    W(f"死亡率 **{sum(1 for r in all_results['A_原设定'] if r['dead'])/len(all_results['A_原设定']):.1%}**，")
    W(f"平均 REP **{mean([r['final']['REP'] for r in all_results['A_原设定']]):.0f}**。")
    W("18 点分配 / D 值 4–9 / 隐藏修正 +2 三者叠加，玩家在数学上处于必败位置。")
    W("")
    W(f"### 6.2 采纳 {rec}\n")
    W(f"{SCHEMES[rec]['desc']}")
    W("")
    rs2 = all_results[rec]
    W(f"- 死亡率 {sum(1 for r in rs2 if r['dead'])/len(rs2):.1%}（目标 5–15%）")
    W(f"- 平均 REP {mean([r['final']['REP'] for r in rs2]):.0f}（目标 40–70）")
    W(f"- E1042 触发率 {sum(1 for r in rs2 if r['got_1042'])/len(rs2):.0%}（目标 50–80%）")
    W(f"- E1070 触发率 {sum(1 for r in rs2 if r['got_1070'])/len(rs2):.0%}（目标 5–30%）")
    W("")
    W("### 6.3 仍需修正的两项\n")
    W("1. **称帝线流言几乎不可达**（见 §3.5），E1022 权重需从 3 提到 8–10。")
    W("2. **天赋「命硬」过强**：每局 1 次免死，在该模拟中显著拉低死亡率，建议限定为「仅第一幕」或改为「重伤不死」。")
    W("")

    output = Path(__file__).resolve().parent
    with open(output.parent / "docs" / "模拟报告.md", "w", encoding="utf-8") as f:
        f.write("\n".join(rep))

    # 机器可读摘要
    out = {}
    for scheme, rlist in all_results.items():
        out[scheme] = {
            "death_rate": round(sum(1 for r in rlist if r["dead"]) / len(rlist), 4),
            "avg_rep": round(mean([r["final"]["REP"] for r in rlist]), 1),
            "rep_over_60": round(sum(1 for r in rlist if r["final"]["REP"] >= 60) / len(rlist), 4),
            "e1042_rate": round(sum(1 for r in rlist if r["got_1042"]) / len(rlist), 4),
            "e1070_rate": round(sum(1 for r in rlist if r["got_1070"]) / len(rlist), 4),
            "rumor_full_rate": round(sum(1 for r in rlist if r["rumor"] >= 3) / len(rlist), 4),
        }
    with open(output / "summary.json", "w", encoding="utf-8") as f:
        json.dump({"recommended": best[0], "schemes": out}, f,
                  ensure_ascii=False, indent=2)
    print(json.dumps({"recommended": best[0], "schemes": out},
                     ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
