import unittest
from unittest.mock import patch

import act1_sim as sim


class DeathRulesTest(unittest.TestCase):
    def state(self, flags=(), rep=-10, luck_once=False):
        return {
            "flags": set(flags), "REP": rep, "VIT": 4,
            "dead": False, "talent": {"luck_once": luck_once},
        }

    def test_first_punishment_does_not_count_as_prior_offense(self):
        for event, (choice, _, punishment, threshold, _) in sim.FATAL_TABLE.items():
            with self.subTest(event=event):
                state = self.state(rep=threshold)
                sim.do_effect(state, {"REP": -10, "FLAG": [punishment]}, event, choice)
                self.assertFalse(state["dead"])
                self.assertIn(punishment, state["flags"])

    def test_successful_punishment_does_not_kill_repeat_offender(self):
        state = self.state(["被杖责"], rep=-20)
        sim.do_effect(state, {"REP": -5, "VIT": -1}, 1014, "求饶")
        self.assertFalse(state["dead"])

    def test_declining_illegal_trade_does_not_kill(self):
        state = self.state(["stain_盗窃"], rep=-40)
        sim.do_effect(state, {"REP": 3}, 1041, "不干")
        self.assertFalse(state["dead"])

    def test_negative_reputation_alone_does_not_kill(self):
        state = self.state(rep=3)
        sim.do_effect(state, {"REP": -50})
        self.assertEqual(state["REP"], -47)
        self.assertFalse(state["dead"])

    def test_failed_repeat_offenses_kill_at_each_threshold(self):
        for event, (choice, prior, punishment, threshold, cause) in sim.FATAL_TABLE.items():
            with self.subTest(event=event):
                state = self.state([prior], rep=threshold + 1)
                sim.do_effect(state, {"REP": -1, "FLAG": [punishment]}, event, choice)
                self.assertTrue(state["dead"])
                self.assertEqual(state["death_rule"], cause)

    def test_repeat_offenses_above_threshold_do_not_kill(self):
        for event, (choice, prior, punishment, threshold, _) in sim.FATAL_TABLE.items():
            with self.subTest(event=event):
                state = self.state([prior], rep=threshold + 2)
                sim.do_effect(state, {"REP": -1, "FLAG": [punishment]}, event, choice)
                self.assertFalse(state["dead"])

    def test_partial_outcome_never_kills_even_with_failure_effects(self):
        state = self.state(["被杖责"], rep=-30)
        sim.do_effect(state, {"REP": -10, "FLAG": ["被杖责"]},
                      1014, "求饶", allow_fatal=False)
        self.assertFalse(state["dead"])

    def test_luck_once_saves_only_one_fatal_outcome(self):
        state = self.state(["被杖责"], rep=-30, luck_once=True)
        effect = {"REP": -10, "FLAG": ["被杖责"]}
        sim.do_effect(state, effect, 1014, "求饶")
        self.assertFalse(state["dead"])
        self.assertFalse(state["talent"]["luck_once"])
        sim.do_effect(state, effect, 1014, "求饶")
        self.assertTrue(state["dead"])

    def test_seed_reproduces_simulation(self):
        first = sim.simulate("汉军旗", "balanced", "FINAL_修法2", seed=20261115)
        second = sim.simulate("汉军旗", "balanced", "FINAL_修法2", seed=20261115)
        self.assertEqual(first, second)

    def test_repeatable_events_supply_prior_offenses_in_game_flow(self):
        for event_id, cause in ((1011, "被反噬"), (1041, "被告发")):
            with self.subTest(event=event_id):
                state = sim.new_state("汉军旗", "balanced", "FINAL_修法2")
                state.update(REP=-30, GUI=0, FATE=0)
                count = 0

                def pick_event(population, **kwargs):
                    return [next((event for event in population if event["id"] == event_id), population[0])]

                def pick_choice(current, event, strategy):
                    nonlocal count
                    if event["id"] != event_id:
                        return {"text": "等待", "cost": None, "check": None, "S": {}, "P": None, "F": {}}
                    count += 1
                    if event_id == 1011:
                        current["GUI"] = 0 if count == 1 else 7
                        return event["choices"][0 if count == 1 else 2]
                    current["GUI"] = 0
                    return event["choices"][0]

                with patch.object(sim, "new_state", return_value=state), \
                     patch.object(sim, "pick_talents", return_value=[]), \
                     patch.object(sim.random, "choices", side_effect=pick_event), \
                     patch.object(sim, "choose", side_effect=pick_choice):
                    result = sim.simulate("汉军旗", "balanced", "FINAL_修法2")
                occurrences = [log for log in result["log"] if log["event"] == event_id]
                self.assertEqual([log["step"] for log in occurrences], [1, 6])
                self.assertTrue(result["dead"])
                self.assertEqual(state["death_rule"], cause)

    def test_monthly_event_spends_money_without_double_salary(self):
        event = sim.EVENTS[1040]
        for choice in event["choices"]:
            self.assertNotIn("SIL", choice["S"])
        for choice in event["choices"][1:]:
            self.assertEqual(choice["cost"], {"SIL": 1})

    def test_reputation_bounds_preserve_negative_values(self):
        state = self.state(rep=-99)
        sim.do_effect(state, {"REP": -10})
        self.assertEqual(state["REP"], -100)
        sim.do_effect(state, {"REP": 250})
        self.assertEqual(state["REP"], 100)

    def test_rumor_sources_share_three_distinct_flags(self):
        self.assertIn(1025, set(sim.EVENTS))
        state = self.state()
        state["rumor"] = set()
        for _ in range(5):
            sim.do_effect(state, {"RUMOR": True})
        self.assertEqual(state["rumor"], {"rumor_1", "rumor_2", "rumor_3"})
        self.assertTrue(state["rumor"].issubset(state["flags"]))


if __name__ == "__main__":
    unittest.main()
