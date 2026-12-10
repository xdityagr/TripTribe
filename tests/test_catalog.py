"""Editorial data: home cities, holidays, long weekends and city notes."""
import re
import unittest
from datetime import date
from backend.catalog import CITIES, CITY_INFO, HOLIDAYS, HOME_CITIES, LONG_WEEKENDS, long_weekends
from backend.engine import MODES

METROS = dict(Bengaluru="BLR", Mumbai="BOM", Delhi="DEL", Chennai="MAA", Hyderabad="HYD", Kolkata="CCU",
              Pune="PNQ", Ahmedabad="AMD", Lucknow="LKO", Chandigarh="IXC")


def public(day, name="Holiday"):
    return dict(date=day, name=name, kind="Public holiday")


class HomeCityTests(unittest.TestCase):
    def test_every_catalogue_city_and_metro_is_a_home_city(self):
        self.assertEqual(set(HOME_CITIES), set(CITIES) | set(METROS))
        for name, code in METROS.items():
            self.assertEqual(HOME_CITIES[name]["airport"], code, name)
        for name, code in dict(Jaipur="JAI", Udaipur="UDR", Kochi="COK", Panaji="GOI", Mysuru="MYQ").items():
            self.assertEqual(HOME_CITIES[name]["airport"], code, name)

    def test_home_cities_have_a_state_coordinates_and_an_airport_code(self):
        for name, city in HOME_CITIES.items():
            self.assertEqual(set(city), {"state", "lat", "lon", "airport"}, name)
            self.assertTrue(city["state"], name)
            self.assertTrue(8 <= city["lat"] <= 31 and 72 <= city["lon"] <= 89, name)
            self.assertRegex(city["airport"], r"^[A-Z]{3}$")
        for name, (state, _, lat, lon) in CITIES.items():
            self.assertEqual((HOME_CITIES[name]["state"], HOME_CITIES[name]["lat"], HOME_CITIES[name]["lon"]),
                             (state, lat, lon))


class HolidayTests(unittest.TestCase):
    def test_holidays_cover_2026_and_2027_in_date_order(self):
        self.assertEqual(HOLIDAYS, sorted(HOLIDAYS, key=lambda h: h["date"]))
        for h in HOLIDAYS:
            self.assertEqual(set(h), {"date", "name", "kind"})
            self.assertIn(date.fromisoformat(h["date"]).year, (2026, 2027))
            self.assertIn(h["kind"], ("Public holiday", "Festival"))
        days = {(h["date"], h["name"]) for h in HOLIDAYS}
        for year in (2026, 2027):
            for md, name in (("01-26", "Republic Day"), ("08-15", "Independence Day"),
                             ("10-02", "Gandhi Jayanti"), ("12-25", "Christmas")):
                self.assertIn((f"{year}-{md}", name), days)
        self.assertIn(("2026-11-08", "Diwali"), days)
        self.assertIn(("2027-10-29", "Diwali"), days)

    def test_friday_and_monday_holidays_join_the_weekend(self):
        self.assertEqual(long_weekends([public("2026-12-25", "Christmas")]),
                         [dict(start="2026-12-25", end="2026-12-27", days=3, holiday="Christmas", leave=0)])
        self.assertEqual(long_weekends([public("2026-01-26")])[0]["start"], "2026-01-24")

    def test_thursday_and_tuesday_holidays_need_one_bridge_day(self):
        thursday = long_weekends([public("2026-03-26")])[0]
        self.assertEqual((thursday["start"], thursday["end"], thursday["days"], thursday["leave"]),
                         ("2026-03-26", "2026-03-29", 4, 1))
        tuesday = long_weekends([public("2026-10-20")])[0]
        self.assertEqual((tuesday["start"], tuesday["end"], tuesday["days"], tuesday["leave"]),
                         ("2026-10-17", "2026-10-20", 4, 1))

    def test_midweek_weekend_and_festival_days_make_no_long_weekend(self):
        self.assertEqual(long_weekends([public("2026-03-04"), public("2026-03-21"), public("2026-11-08")]), [])
        self.assertEqual(long_weekends([dict(public("2026-09-14"), kind="Festival")]), [])

    def test_breaks_that_touch_are_merged(self):
        merged = long_weekends([public("2027-04-15", "Ram Navami"), public("2027-04-19", "Mahavir Jayanti")])
        self.assertEqual(merged, [dict(start="2027-04-15", end="2027-04-19", days=5,
                                       holiday="Ram Navami · Mahavir Jayanti", leave=1)])

    def test_the_published_long_weekends_come_from_the_holiday_list(self):
        self.assertEqual(LONG_WEEKENDS, long_weekends(HOLIDAYS))
        self.assertIn(dict(start="2026-12-25", end="2026-12-27", days=3, holiday="Christmas", leave=0), LONG_WEEKENDS)
        for w in LONG_WEEKENDS:
            start, end = date.fromisoformat(w["start"]), date.fromisoformat(w["end"])
            self.assertEqual((end-start).days+1, w["days"])
            self.assertGreaterEqual(w["days"], 3)


class CityInfoTests(unittest.TestCase):
    def test_every_destination_has_editorial_notes(self):
        self.assertEqual(set(CITY_INFO), set(CITIES))
        for city, info in CITY_INFO.items():
            self.assertEqual(set(info), {"best_months", "mode", "day_cost", "season"}, city)
            self.assertTrue(info["best_months"])
            self.assertTrue(all(m in range(1, 13) for m in info["best_months"]), city)
            self.assertIn(info["mode"], MODES)
            self.assertIsInstance(info["day_cost"], int)
            self.assertTrue(500 <= info["day_cost"] <= 20000, city)
            self.assertTrue(info["season"] and len(info["season"]) <= 60 and not re.search(r"\.$", info["season"]), city)


if __name__ == "__main__":
    unittest.main()
