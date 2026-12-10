"""Planner engine: how the group gets between stops, and reordering a day."""
import unittest
from backend.catalog import PLACES
from backend.engine import WALK_KM, distance, generate, hop, leg, origin, replan, schedule


def trip(city="Udaipur", mode="Auto", **extra):
    t = dict(city=city, mode=mode, pace="Packed", start=540, end=1080, duration=1, budget=10000,
             members=["Ali", "Bea"], interests=[], origin_id=None)
    t.update(extra)
    return t


def at(key):
    return PLACES[key]["lat"], PLACES[key]["lon"]


class GettingBetweenStopsTests(unittest.TestCase):
    def test_short_legs_are_walked_and_longer_ones_use_the_trip_mode(self):
        near = (at("udaipur-2"), at("udaipur-3"))  # Gangaur Ghat to Bagore Ki Haveli, a few hundred metres
        far = (at("udaipur-1"), at("udaipur-4"))  # City Palace to Shilpgram, several km
        self.assertLess(distance(*near), WALK_KM)
        self.assertGreater(distance(*far), WALK_KM)
        self.assertEqual(hop(*near, "Taxi")["mode"], "Walk")
        self.assertEqual(hop(*near, "Taxi"), leg(*near, "Walk"))
        self.assertEqual(hop(*far, "Taxi")["mode"], "Taxi")
        self.assertEqual(hop(*far, "Taxi"), leg(*far, "Taxi"))
        self.assertEqual(hop(*near, "Walk")["cost"], 0)

    def test_every_leg_names_its_mode_and_a_day_mixes_walk_and_ride(self):
        t = trip()
        modes = set()
        for day in generate(dict(t, duration=2)):
            for stop in day:
                self.assertIn(stop["leg"]["mode"], ("Walk", "Auto"))
                if stop["leg"]["mode"] == "Walk":
                    self.assertLessEqual(stop["leg"]["km"], WALK_KM)
                modes.add(stop["leg"]["mode"])
        self.assertEqual(modes, {"Walk", "Auto"})

    def test_plain_leg_keeps_the_requested_mode_for_comparisons(self):
        a, b = at("udaipur-2"), at("udaipur-3")
        for mode in ("Walk", "Auto", "Taxi"):
            self.assertEqual(leg(a, b, mode)["mode"], mode)

    def test_return_leg_counts_towards_the_day_end(self):
        t = trip(end=600)
        # 9:00 start, 100 min palace visit: ends at 10:40 or later, after a 10:00 return-by.
        self.assertIsNone(schedule(t, ["udaipur-1"]))
        self.assertTrue(schedule(dict(t, end=1080), ["udaipur-1"]))


class ReplanTests(unittest.TestCase):
    def setUp(self):
        self.t = trip(city="Jaipur")
        self.day = schedule(self.t, ["jaipur-1", "jaipur-3", "jaipur-2"])
        self.assertTrue(self.day)

    def test_reorders_a_planned_day_like_the_engine_would_schedule_it(self):
        ids = ["jaipur-2", "jaipur-1", "jaipur-3"]
        self.assertEqual(replan(self.t, self.day, ids), schedule(self.t, ids))

    def test_visited_stops_keep_their_place_and_times(self):
        self.day[0]["status"] = "Visited"
        result = replan(self.t, self.day, ["jaipur-1", "jaipur-2", "jaipur-3"])
        self.assertEqual(result[0], self.day[0])
        self.assertGreaterEqual(result[1]["arrival"], self.day[0]["end"] + 10)
        with self.assertRaisesRegex(ValueError, "visited or skipped"):
            replan(self.t, self.day, ["jaipur-3", "jaipur-1", "jaipur-2"])

    def test_pinned_times_cannot_move(self):
        self.day[2]["pinned"] = True
        with self.assertRaisesRegex(ValueError, "pinned time"):
            replan(self.t, self.day, ["jaipur-2", "jaipur-1", "jaipur-3"])
        # A change after a pinned stop leaves its time alone, and the pin survives.
        self.day[2]["pinned"] = False
        self.day[0]["pinned"] = True
        result = replan(self.t, self.day, ["jaipur-1", "jaipur-2", "jaipur-3"])
        self.assertEqual(result[0]["arrival"], self.day[0]["arrival"])
        self.assertTrue(result[0]["pinned"])
        self.assertEqual([s["id"] for s in result], ["jaipur-1", "jaipur-2", "jaipur-3"])

    def test_an_order_that_does_not_fit_is_refused_with_the_given_reason(self):
        late = dict(self.t, end=700)
        with self.assertRaisesRegex(ValueError, "No room"):
            replan(late, self.day, ["jaipur-1", "jaipur-3", "jaipur-2"], misfit="No room")

    def test_origin_defaults_to_the_city_centre(self):
        self.assertEqual(origin(self.t), (26.9239, 75.8267))
        self.assertEqual(origin(dict(self.t, origin_id="jaipur-4")), at("jaipur-4"))


if __name__ == "__main__":
    unittest.main()
