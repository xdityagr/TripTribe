"""People search, public profiles, the tribe, blocks, trip invites and activity."""
import unittest
from unittest import mock
from tt_support import isolate
from fastapi.testclient import TestClient
from backend import app as module
from backend.util import LIMITS


def client():
    return TestClient(module.app)


class Base(unittest.TestCase):
    def setUp(self):
        isolate(self)
        self.people = {}

    def user(self, username, name=None, **profile):
        c = client()
        r = c.post("/api/auth/dev", json=dict(name=name or username.title(), username=username))
        self.assertEqual(r.status_code, 200, r.text)
        if profile:
            self.assertEqual(c.post("/api/profile", json=profile).status_code, 200)
        self.people[username] = c
        return c

    def tribe(self, c, username, op):
        r = c.post("/api/tribe", json=dict(username=username, op=op))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def connect(self, a, b):
        self.tribe(self.people[a], b, "request")
        self.tribe(self.people[b], a, "accept")

    def search(self, c, q):
        r = c.get("/api/people", params={"q": q})
        self.assertEqual(r.status_code, 200, r.text)
        return [p["username"] for p in r.json()]

    def trip(self, c, city="Kochi"):
        r = c.post("/api/trips", json=dict(city=city, date="2026-12-20", members=["Ali", "Bea"], interests=["Food"]))
        return c.get("/api/trips/" + r.json()["id"]).json()

    def activity(self, c):
        return c.get("/api/activity").json()


class SearchTests(Base):
    def test_search_by_username_or_name(self):
        me = self.user("aanya")
        self.user("ravi.k", "Ravi Kumar", home="Pune")
        self.user("kumar_s", "Sita K")
        self.user("bea", "Bea Ravindran")
        client().get("/api/home")  # a guest, never listed
        self.assertEqual(self.search(me, "ravi"), ["ravi.k", "bea"])  # username prefix first, then a name word
        self.assertEqual(self.search(me, "@KUMAR"), ["kumar_s", "ravi.k"])
        result = me.get("/api/people", params={"q": "ravi.k"}).json()
        self.assertEqual(result, [dict(username="ravi.k", name="Ravi Kumar", avatar=None, home="Pune", relation="none")])
        self.assertEqual(self.search(me, "aan"), ["aanya"])
        self.assertEqual(me.get("/api/people", params={"q": "aan"}).json()[0]["relation"], "self")
        self.assertEqual(self.search(me, "k_"), [])  # _ and % are literal, not wildcards
        self.assertEqual(self.search(me, "%a"), [])
        self.assertEqual(self.search(me, "traveller"), [])

    def test_search_needs_an_account_and_two_characters(self):
        self.user("aanya")
        self.assertEqual(client().get("/api/people", params={"q": "aanya"}).status_code, 401)
        self.assertEqual(self.people["aanya"].get("/api/people", params={"q": "a"}).status_code, 400)

    def test_at_most_twenty(self):
        me = self.user("aanya")
        for i in range(23):
            self.user(f"trav{i:02d}")
        self.assertEqual(len(self.search(me, "trav")), 20)

    def test_discoverable_and_blocks(self):
        me = self.user("aanya")
        self.user("open.one")
        self.user("open.tribe", privacy=dict(discoverable="tribe"))
        self.user("open.nobody", privacy=dict(discoverable="nobody"))
        self.assertEqual(self.search(me, "open"), ["open.one"])
        self.connect("aanya", "open.tribe")
        self.connect("aanya", "open.nobody")
        self.assertEqual(self.search(me, "open"), ["open.tribe", "open.one"])  # tribe first
        self.assertEqual(self.search(self.people["open.nobody"], "open.nob"), ["open.nobody"])  # you find yourself
        self.tribe(self.people["open.one"], "aanya", "block")
        self.assertEqual(self.search(me, "open"), ["open.tribe"])
        self.assertEqual(self.search(self.people["open.one"], "aanya"), [])


class ProfileTests(Base):
    def test_public_profile(self):
        me = self.user("aanya")
        ravi = self.user("ravi", "Ravi", home="Kochi", bio="Slow trains", languages=["Malayalam"], cover="Kochi",
                         style=dict(name="Foodie", pace="Packed", interests=["Food"]))
        self.trip(ravi)
        ravi.post("/api/community", json=dict(city="Kochi", kind="Hidden gem", title="Quiet ghat", text="Go early",
                                              date="2026-12-01"))
        ravi.post("/api/community", json=dict(city="Kochi", kind="Hidden gem", title="For my tribe", text="Shh",
                                              date="2026-12-01", visibility="tribe"))
        p = me.get("/api/users/@Ravi").json()
        self.assertEqual({k: p[k] for k in ("username", "name", "avatar", "cover", "bio", "home", "languages", "relation",
                                            "can_add", "private")},
                         dict(username="ravi", name="Ravi", avatar=None, cover="Kochi", bio="Slow trains", home="Kochi",
                              languages=["Malayalam"], relation="none", can_add=True, private=False))
        self.assertEqual(p["style"]["name"], "Foodie")
        self.assertEqual(p["counts"], dict(trips=1, tribe=0, posts=1))
        self.assertEqual([x["title"] for x in p["posts"]], ["Quiet ghat"])
        self.connect("aanya", "ravi")
        p = me.get("/api/users/ravi").json()
        self.assertEqual((p["relation"], p["counts"]["posts"], p["counts"]["tribe"]), ("tribe", 2, 1))
        self.assertEqual(client().get("/api/users/ravi").json()["can_add"], False)  # guests can't invite
        self.assertEqual(me.get("/api/users/aanya").json()["relation"], "self")

    def test_private_profiles_and_unknown_users(self):
        me = self.user("aanya")
        self.user("quiet", bio="Hidden", privacy=dict(discoverable="nobody", add_to_trips="tribe"))
        p = me.get("/api/users/quiet").json()
        self.assertEqual((p["private"], p["bio"], p["counts"], p["posts"], p["can_add"], p["name"]),
                         (True, "", None, [], False, "Quiet"))
        self.connect("aanya", "quiet")  # you can still ask someone who showed you their code
        p = me.get("/api/users/quiet").json()
        self.assertEqual((p["private"], p["bio"], p["can_add"]), (False, "Hidden", True))
        self.assertEqual(me.get("/api/users/nobody.here").status_code, 404)
        self.tribe(me, "quiet", "block")
        self.assertEqual(self.people["quiet"].get("/api/users/aanya").status_code, 404)
        self.assertEqual(me.get("/api/users/quiet").status_code, 404)


class TribeTests(Base):
    def test_request_accept_and_remove(self):
        a, b = self.user("aanya"), self.user("bea")
        self.assertEqual(self.tribe(a, "bea", "request")["relation"], "requested")
        self.assertEqual(self.tribe(a, "bea", "request")["relation"], "requested")  # asking twice is harmless
        self.assertEqual([p["username"] for p in a.get("/api/tribe").json()["outgoing"]], ["bea"])
        incoming = b.get("/api/tribe").json()["incoming"]
        self.assertEqual(incoming, [dict(username="aanya", name="Aanya", avatar=None, home=None, relation="incoming")])
        items = self.activity(b)
        self.assertEqual(len(items), 1)
        self.assertEqual((items[0]["kind"], items[0]["actor"]["username"], items[0]["target"], items[0]["read"]),
                         ("tribe_request", "aanya", dict(relation="incoming"), False))
        self.assertEqual(b.get("/api/home").json()["unread"], 1)
        self.assertEqual(self.tribe(b, "aanya", "accept")["relation"], "tribe")
        self.assertEqual(b.get("/api/home").json()["unread"], 0)
        self.assertEqual(self.activity(b)[0]["target"], dict(relation="tribe"))
        self.assertEqual(self.activity(a)[0]["kind"], "tribe_accept")
        self.assertEqual([p["username"] for p in a.get("/api/tribe").json()["members"]], ["bea"])
        self.assertEqual(self.tribe(b, "aanya", "remove")["relation"], "none")
        self.assertEqual(a.get("/api/tribe").json()["members"], [])

    def test_asking_back_accepts(self):
        a, b = self.user("aanya"), self.user("bea")
        self.tribe(a, "bea", "request")
        self.assertEqual(self.tribe(b, "aanya", "request")["relation"], "tribe")

    def test_decline_and_cancel_clear_the_request(self):
        a, b = self.user("aanya"), self.user("bea")
        self.tribe(a, "bea", "request")
        self.tribe(b, "aanya", "decline")
        self.assertEqual((b.get("/api/tribe").json()["incoming"], self.activity(b)), ([], []))
        self.tribe(a, "bea", "request")
        self.tribe(a, "bea", "cancel")
        self.assertEqual((b.get("/api/tribe").json()["incoming"], self.activity(b)), ([], []))

    def test_wrong_moves_are_refused(self):
        a, _ = self.user("aanya"), self.user("bea")
        for op in ("accept", "decline", "cancel", "remove"):
            self.assertEqual(a.post("/api/tribe", json=dict(username="bea", op=op)).status_code, 400, op)
        self.assertEqual(a.post("/api/tribe", json=dict(username="aanya", op="request")).status_code, 400)
        self.assertEqual(a.post("/api/tribe", json=dict(username="ghost", op="request")).status_code, 404)
        self.assertEqual(a.post("/api/tribe", json=dict(username="bea", op="hug")).status_code, 400)
        guest = client()
        self.assertEqual(guest.post("/api/tribe", json=dict(username="bea", op="request")).status_code, 401)
        self.assertEqual(guest.get("/api/tribe").status_code, 401)

    def test_requests_are_rate_limited(self):
        a = self.user("aanya")
        for name in ("b1b", "b2b", "b3b"):
            self.user(name)
        with mock.patch.dict(LIMITS, {"tribe": (2, 86400)}):
            self.tribe(a, "b1b", "request")
            self.tribe(a, "b2b", "request")
            self.assertEqual(a.post("/api/tribe", json=dict(username="b3b", op="request")).status_code, 429)

    def test_suggestions_are_people_you_travelled_with(self):
        a, b = self.user("aanya"), self.user("bea")
        self.user("hidden", privacy=dict(discoverable="nobody"))
        t = self.trip(a)
        for c in (b, self.people["hidden"]):
            c.post("/api/join/" + t["invite"])
        guest = client()
        guest.post("/api/join/" + t["invite"])
        suggested = a.get("/api/tribe").json()["suggested"]
        self.assertEqual(suggested, [dict(username="bea", name="Bea", avatar=None, home=None, relation="none", trips=1)])
        self.tribe(a, "bea", "request")
        self.assertEqual(a.get("/api/tribe").json()["suggested"], [])

    def test_blocking_hides_people_from_each_other(self):
        a, b = self.user("aanya"), self.user("bea")
        self.connect("aanya", "bea")
        t = self.trip(a)
        a.post(f"/api/trips/{t['id']}/add", json=dict(username="bea"))
        self.assertEqual(self.tribe(b, "aanya", "block"), {"ok": True, "blocked": True})
        self.assertEqual(a.get("/api/tribe").json()["members"], [])
        self.assertEqual(self.activity(a), [])
        self.assertEqual(self.activity(b), [])
        self.assertEqual(a.post(f"/api/trips/{t['id']}/add", json=dict(username="bea")).status_code, 404)
        self.assertEqual(a.post("/api/tribe", json=dict(username="bea", op="request")).status_code, 404)
        self.assertEqual(a.get("/api/trips/" + t["id"]).json()["invites"], [])
        out = self.tribe(b, "aanya", "unblock")
        self.assertEqual((out["relation"], out["blocked"]), ("none", False))
        self.assertEqual(self.search(a, "bea"), ["bea"])


class InviteTests(Base):
    def setUp(self):
        super().setUp()
        self.a, self.b = self.user("aanya"), self.user("bea")
        self.t = self.trip(self.a)

    def add(self, username, c=None, tid=None):
        return (c or self.a).post(f"/api/trips/{tid or self.t['id']}/add", json=dict(username=username))

    def test_invite_accept_and_take_a_seat(self):
        r = self.add("@Bea")
        self.assertEqual(r.status_code, 200, r.text)
        invite = r.json()["invite"]
        self.assertEqual({k: invite[k] for k in ("username", "name", "status")}, dict(username="bea", name="Bea", status="pending"))
        self.assertEqual(self.add("bea").json()["invite"]["id"], invite["id"])  # one pending invite at a time
        self.assertEqual(self.a.get("/api/trips/" + self.t["id"]).json()["invites"],
                         [dict(username="bea", name="Bea", avatar=None, id=invite["id"], status="pending")])
        item = self.activity(self.b)[0]
        self.assertEqual((item["kind"], item["actor"]["username"]), ("trip_invite", "aanya"))
        self.assertEqual(item["target"], dict(invite=invite["id"], status="pending", trip=dict(
            id=None, title="Kochi journal", city="Kochi", date="2026-12-20", duration=2)))
        self.assertEqual(self.b.get("/api/trips/" + self.t["id"]).status_code, 404)
        r = self.b.post(f"/api/invites/{invite['id']}", json=dict(op="accept"))
        self.assertEqual(r.json(), dict(ok=True, status="accepted", id=self.t["id"], seats=["Bea"]))
        trip = self.b.get("/api/trips/" + self.t["id"]).json()
        self.assertEqual((trip["owner"], trip["invites"][0]["status"]), (False, "accepted"))
        self.assertEqual(self.activity(self.b)[0]["target"]["trip"]["id"], self.t["id"])
        self.assertEqual(self.activity(self.a)[0]["kind"], "trip_accept")
        self.assertEqual(self.b.post(f"/api/invites/{invite['id']}", json=dict(op="accept")).status_code, 409)
        self.assertEqual(self.add("bea").status_code, 409)  # already on the trip

    def test_decline_cancel_and_who_may_answer(self):
        iid = self.add("bea").json()["invite"]["id"]
        self.user("carol")
        for c in (self.a, self.people["carol"], client()):
            self.assertEqual(c.post(f"/api/invites/{iid}", json=dict(op="accept")).status_code, 404)
        self.assertEqual(self.b.post(f"/api/invites/{iid}", json=dict(op="maybe")).status_code, 400)
        self.assertEqual(self.b.post(f"/api/invites/{iid}", json=dict(op="decline")).json()["status"], "declined")
        self.assertEqual(self.b.get("/api/trips/" + self.t["id"]).status_code, 404)
        iid = self.add("bea").json()["invite"]["id"]  # asking again replaces the declined invite
        self.assertEqual([i["status"] for i in self.a.get("/api/trips/" + self.t["id"]).json()["invites"]], ["pending"])
        self.assertEqual(self.b.post(f"/api/invites/{iid}", json=dict(op="cancel")).status_code, 404)  # not on the trip
        self.assertEqual(self.a.post(f"/api/invites/{iid}", json=dict(op="cancel")).json(), {"ok": True})
        self.assertEqual(self.activity(self.b), [])
        self.assertEqual(self.b.post(f"/api/invites/{iid}", json=dict(op="accept")).status_code, 404)

    def test_add_to_trips_privacy(self):
        self.b.post("/api/profile", json=dict(privacy=dict(add_to_trips="nobody")))
        self.assertEqual(self.add("bea").status_code, 403)
        self.b.post("/api/profile", json=dict(privacy=dict(add_to_trips="tribe")))
        self.assertEqual(self.add("bea").status_code, 403)
        self.connect("aanya", "bea")
        self.assertEqual(self.add("bea").status_code, 200)

    def test_only_travellers_with_accounts_can_invite(self):
        self.user("carol")
        self.assertEqual(self.add("bea", self.people["carol"]).status_code, 404)  # not on the trip
        guest = client()
        guest_trip = self.trip(guest)
        self.assertEqual(self.add("bea", guest, guest_trip["id"]).status_code, 401)
        self.assertEqual(self.add("aanya").status_code, 400)
        self.assertEqual(self.add("ghost").status_code, 404)
        with mock.patch.dict(LIMITS, {"invite": (0, 86400)}):
            self.assertEqual(self.add("bea").status_code, 429)


class ActivityTests(Base):
    def test_join_requests_and_marking_read(self):
        a, b = self.user("aanya"), self.user("bea")
        a.post("/api/community", json=dict(city="Kochi", kind="Join a day", title="Walk", text="Come along",
                                           date="2026-12-20", capacity=2))
        post = b.get("/api/community/Kochi").json()[0]
        b.post("/api/community/" + post["id"], json={"op": "request"})
        item = self.activity(a)[0]
        self.assertEqual((item["kind"], item["actor"]["name"], item["target"]["post"], item["target"]["title"]),
                         ("join_request", "Bea", post["id"], "Walk"))
        key = a.get("/api/community/Kochi").json()[0]["applicants"][0]["key"]
        a.post("/api/community/" + post["id"], json=dict(op="Accept", key=key))
        self.assertEqual(self.activity(b)[0]["kind"], "join_accept")
        self.assertEqual(b.get("/api/home").json()["unread"], 1)
        self.assertEqual(b.post("/api/activity/read").json(), {"ok": True, "unread": 0})
        self.assertEqual(b.get("/api/home").json()["unread"], 0)
        self.assertTrue(self.activity(b)[0]["read"])
        a.post("/api/community/" + post["id"], json={"op": "delete"})
        self.assertEqual((self.activity(a), self.activity(b)), ([], []))


if __name__ == "__main__":
    unittest.main()
