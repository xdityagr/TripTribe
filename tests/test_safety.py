"""Safety fixes from the accounts and Tribe review: reports, story visibility, guests, blocks and privacy,
trip shares, sessions, uploads and deployment files. Each class covers one finding."""
import base64
import io
import os
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock
from tt_support import isolate
from fastapi.testclient import TestClient
from PIL import Image
from backend import app as module, accounts, media, moderate, store, util
from backend.feed import KINDS
from backend.util import LIMITS

ROOT = Path(__file__).resolve().parents[1]
DAY_US = 86400 * 1_000_000


def client():
    return TestClient(module.app)


def jpeg(size=(64, 64), color="red"):
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "JPEG")
    return out.getvalue()


def data_url(color="green"):
    return "data:image/jpeg;base64," + base64.b64encode(jpeg(color=color)).decode()


class Base(unittest.TestCase):
    def setUp(self):
        isolate(self)
        self.people = {}

    def user(self, username, **profile):
        c = client()
        r = c.post("/api/auth/dev", json=dict(name=username.title(), username=username))
        self.assertEqual(r.status_code, 200, r.text)
        if profile:
            self.assertEqual(c.post("/api/profile", json=profile).status_code, 200)
        self.people[username] = c
        return c

    def connect(self, a, b):
        self.people[a].post("/api/tribe", json=dict(username=b, op="request"))
        self.people[b].post("/api/tribe", json=dict(username=a, op="accept"))

    def gem(self, c, title="Quiet ghat", city="Kochi", **extra):
        r = c.post("/api/community", json=dict(city=city, kind="Hidden gem", title=title, text="Go early",
                                               date="2026-12-01", **extra))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["id"]

    def titles(self, c, city="Kochi"):
        r = c.get("/api/feed", params=dict(city=city, scope="city"))
        self.assertEqual(r.status_code, 200, r.text)
        return [p["title"] for p in r.json()["posts"]]

    def trip(self, c, city="Jaipur", members=("Ali", "Bea")):
        r = c.post("/api/trips", json=dict(city=city, date="2026-12-20", members=list(members)))
        self.assertEqual(r.status_code, 200, r.text)
        return c.get("/api/trips/" + r.json()["id"]).json()

    def act(self, c, t, op, **fields):
        return c.post(f"/api/trips/{t['id']}/action", json=dict(version=t["version"], op=op, **fields))

    def rows(self, sql, *args):
        with store.db() as c:
            return c.execute(sql, args).fetchall()

    def user_id(self, c):
        return self.rows("select user_id from sessions where token=?", accounts.token_key(c.cookies["tt_session"]))[0]["user_id"]


# 1. Reporting a post -----------------------------------------------------------------------------

class ReportTests(Base):
    def report(self, c, pid):
        return c.post("/api/posts/" + pid, json={"op": "report"})

    def test_guests_cannot_report_posts(self):
        pid = self.gem(self.user("aanya"))
        r = self.report(client(), pid)
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.json()["detail"], "Create an account or sign in to report posts.")
        self.assertEqual(self.titles(client()), ["Quiet ghat"])
        self.assertEqual(self.rows("select count(*) as n from reports")[0]["n"], 0)

    def test_a_report_hides_the_post_from_the_reporter_at_once(self):
        a, b, c = self.user("aanya"), self.user("bea"), self.user("carol")
        pid = self.gem(a)
        r = self.report(b, pid)
        self.assertEqual((r.status_code, r.json()), (200, {"ok": True}))
        self.assertEqual(self.titles(b), [])
        self.assertEqual(b.get("/api/community/Kochi").json(), [])
        self.assertEqual(b.get("/api/posts/" + pid).status_code, 404)
        self.assertEqual(b.get("/api/users/aanya").json()["posts"], [])
        self.assertEqual(self.report(b, pid).status_code, 404)  # gone for them, so nothing to report twice
        for other in (a, c, client()):
            self.assertEqual(self.titles(other), ["Quiet ghat"])
        self.assertEqual(self.rows("select count(*) as n from reports")[0]["n"], 1)

    def test_three_reports_from_different_accounts_send_a_post_for_review(self):
        a, viewer = self.user("aanya"), self.user("esha")
        pid = self.gem(a)
        reporters = [self.user(name) for name in ("bea", "carol", "dev")]
        for i, c in enumerate(reporters):
            self.assertEqual(self.report(c, pid).status_code, 200)
            self.assertEqual(self.titles(viewer), [] if i == 2 else ["Quiet ghat"], i)
        self.assertEqual(self.titles(client()), [])
        mine = a.get("/api/posts/" + pid).json()["post"]
        self.assertEqual(mine["review"], "pending")  # the author still sees it, waiting for review
        out = io.StringIO()
        with mock.patch("sys.argv", ["moderate", "list"]), mock.patch("sys.stdout", out):
            moderate.main()
        self.assertIn(pid, out.getvalue())
        with mock.patch("sys.argv", ["moderate", "approve", pid]), mock.patch("sys.stdout", io.StringIO()):
            moderate.main()
        self.assertEqual(self.titles(viewer), ["Quiet ghat"])
        self.assertEqual(self.titles(reporters[0]), [])  # still hidden for the people who reported it
        # After a review it takes three fresh reports again.
        self.assertEqual(self.report(viewer, pid).status_code, 200)
        self.assertEqual(self.titles(client()), ["Quiet ghat"])

    def test_reporting_your_own_post_does_nothing(self):
        a = self.user("aanya")
        pid = self.gem(a)
        for _ in range(3):
            self.assertEqual(self.report(a, pid).json(), {"ok": True})
        self.assertEqual(self.titles(a), ["Quiet ghat"])
        self.assertEqual(self.titles(client()), ["Quiet ghat"])
        self.assertEqual(self.rows("select count(*) as n from reports")[0]["n"], 0)
        self.assertEqual(a.get("/api/posts/" + pid).json()["post"]["review"], "visible")

    def test_reports_are_limited_per_account(self):
        self.assertEqual(LIMITS["report"], (20, 86400))
        a, b = self.user("aanya"), self.user("bea")
        with mock.patch.dict(LIMITS, {"post": (10, 3600), "report": (2, 86400)}):
            pids = [self.gem(a, title=f"Gem {i}") for i in range(3)]
            self.assertEqual([self.report(b, pid).status_code for pid in pids], [200, 200, 429])
        self.assertEqual(self.titles(b), ["Gem 2"])

    def test_the_review_command_takes_ids_that_start_with_a_dash(self):
        a = self.user("aanya")
        pid = self.gem(a)
        with store.db() as c:  # ids are URL-safe base64, so one in 64 starts with "-"
            c.execute("update posts set id=?, body=replace(body, '\"visible\"', '\"pending\"') where id=?", ("-dash-id", pid))
        with mock.patch("sys.argv", ["moderate", "approve", "-dash-id"]), mock.patch("sys.stdout", io.StringIO()):
            moderate.main()
        self.assertEqual(self.titles(client()), ["Quiet ghat"])

    def test_deleting_a_post_clears_its_reports(self):
        a, b = self.user("aanya"), self.user("bea")
        pid = self.gem(a)
        self.report(b, pid)
        a.post("/api/posts/" + pid, json={"op": "delete"})
        self.assertEqual(self.rows("select count(*) as n from reports")[0]["n"], 0)


# 2. Story visibility -----------------------------------------------------------------------------

class StoryVisibilityTests(Base):
    def share(self, c, city="Jaipur", **fields):
        t = self.trip(c, city)
        t = self.act(c, t, "photo", src=data_url())
        self.assertEqual(t.status_code, 200, t.text)
        r = self.act(c, t.json(), "share", photos=True, **fields)
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["story"]

    def keys(self, c, **params):
        r = c.get("/api/stories", params=params)
        self.assertEqual(r.status_code, 200, r.text)
        return [s["key"] for s in r.json()]

    def test_stories_are_listed_only_where_their_owner_chose(self):
        a, b, c = self.user("aanya"), self.user("bea"), self.user("carol")
        self.connect("aanya", "bea")
        b_link = self.share(b)  # the journal's share: a link, as before
        b_tribe = self.share(b, visibility="tribe")
        b_city = self.share(b, visibility="city")
        c_tribe = self.share(c, visibility="tribe")
        c_city = self.share(c, visibility="city")
        a_link = self.share(a)
        guest = client()
        for viewer in (guest, c):
            self.assertEqual(self.keys(viewer, scope="city", city="Jaipur"),
                             [c_city, b_city] if viewer is guest else [c_city, c_tribe, b_city])
        self.assertEqual(self.keys(a, scope="tribe"), [a_link, b_city, b_tribe])
        self.assertEqual(self.keys(a, scope="city", city="Jaipur"), [a_link, c_city, b_city])
        self.assertEqual(self.keys(a, city="Jaipur"), [a_link, b_city, b_tribe, c_city])
        self.assertEqual(set(self.keys(b, scope="tribe")), {b_link, b_tribe, b_city})  # your own, whatever they are
        out = {s["key"]: s for s in a.get("/api/stories", params=dict(city="Jaipur")).json()}
        self.assertEqual((out[a_link]["visibility"], out[b_tribe]["visibility"], out[c_city]["visibility"]),
                         ("link", "tribe", "city"))
        for key in (b_link, b_tribe, b_city, c_tribe):
            story = guest.get("/api/stories/" + key)  # a link always opens
            self.assertEqual(story.status_code, 200, key)
            self.assertEqual(len(story.json()["photos"]), 1)
        home = {t["story"]: t["story_visibility"] for t in b.get("/api/home").json()["trips"]}
        self.assertEqual(home[b_tribe], "tribe")

    def test_choosing_who_sees_a_story(self):
        a = self.user("aanya")
        t = self.trip(a)
        r = self.act(a, t, "share", visibility="world")
        self.assertEqual(r.status_code, 400)
        self.assertEqual(r.json()["detail"], "Choose who sees the story: anyone with the link, your tribe or the city.")
        guest = client()
        gt = self.trip(guest)
        for visibility in ("tribe", "city"):
            r = self.act(guest, gt, "share", visibility=visibility)
            self.assertEqual(r.status_code, 401, visibility)
            self.assertEqual(r.json()["detail"], "Create an account or sign in to share stories on the Tribe.")
        self.assertEqual(self.act(guest, gt, "share").status_code, 200)
        # Updating a story from the journal, which doesn't say, keeps who sees it.
        t = self.act(a, t, "share", visibility="city").json()
        t = self.act(a, t, "share").json()
        self.assertEqual(self.rows("select visibility from stories where trip=?", t["id"])[0]["visibility"], "city")

    def test_stories_shared_before_visibility_existed_stay_unlisted(self):
        a = self.user("aanya")
        key = self.share(a, visibility="city")
        with store.db() as c:
            c.execute("ALTER TABLE stories DROP COLUMN visibility")
            c.execute("update meta set value=? where key=?", ("1", "schema"))
        store.migrate()
        self.assertEqual(self.rows("select visibility from stories")[0]["visibility"], "link")
        self.assertEqual(self.keys(client(), scope="city", city="Jaipur"), [])
        self.assertEqual(self.keys(a, scope="city", city="Jaipur"), [key])  # still yours
        self.assertEqual(client().get("/api/stories/" + key).status_code, 200)


# 3. Guests: accounts for posting, and bounded growth -----------------------------------------------

class GuestWriteTests(Base):
    def test_every_kind_of_post_needs_an_account(self):
        guest = client()
        for kind in KINDS + ["photo"]:
            r = guest.post("/api/community", json=dict(city="Kochi", kind=kind, title="Spam", text="x", date="2026-12-01"))
            self.assertEqual(r.status_code, 401, kind)
            self.assertEqual(r.json()["detail"], "Create an account or sign in to post on the Tribe.")
        self.assertEqual(self.rows("select count(*) as n from posts")[0]["n"], 0)

    def test_asking_to_join_a_day_needs_an_account(self):
        a = self.user("aanya")
        r = a.post("/api/community", json=dict(city="Kochi", kind="Join a day", title="Walk", text="Come along",
                                               date="2026-12-20", capacity=2))
        pid = r.json()["id"]
        guest = client()
        r = guest.post("/api/community/" + pid, json={"op": "request"})
        self.assertEqual(r.status_code, 401)
        self.assertEqual(r.json()["detail"], "Create an account or sign in to ask to join.")
        self.assertEqual(a.get("/api/community/Kochi").json()[0]["applicants"], [])
        self.assertEqual(a.get("/api/activity").json(), [])


class ClientIpTests(unittest.TestCase):
    def request(self, **headers):
        return SimpleNamespace(headers=headers, client=SimpleNamespace(host="10.1.1.1"))

    def test_the_client_address(self):
        both = self.request(**{"x-vercel-forwarded-for": "203.0.113.9", "x-forwarded-for": "198.51.100.7, 10.0.0.1"})
        xff = self.request(**{"x-forwarded-for": " 198.51.100.7 , 10.0.0.1"})
        with mock.patch.dict(os.environ, {"VERCEL": ""}):
            self.assertEqual(util.client_ip(both), "10.1.1.1")  # locally the headers could be anyone's
        with mock.patch.dict(os.environ, {"VERCEL": "1"}):
            self.assertEqual(util.client_ip(both), "203.0.113.9")
            self.assertEqual(util.client_ip(xff), "198.51.100.7")
            self.assertEqual(util.client_ip(self.request()), "10.1.1.1")
        self.assertEqual(util.client_ip(SimpleNamespace(headers={}, client=None)), "unknown")


class GuestGrowthTests(Base):
    def test_new_guests_are_capped_per_network(self):
        self.assertGreaterEqual(LIMITS["guest"], (120, 3600))  # phone networks share addresses (CGNAT)
        known = client()
        known.get("/api/home")
        with mock.patch.dict(LIMITS, {"guest": (3, 3600)}):
            self.assertEqual([client().get("/api/home").status_code for _ in range(2)], [200, 200])
            r = client().get("/api/home")
            self.assertEqual(r.status_code, 429)
            self.assertIn("try again", r.json()["detail"])
            self.assertNotIn("set-cookie", r.headers)
            self.assertEqual(known.get("/api/home").status_code, 200)  # browsers with a session never notice
            # A local server ignores forwarding headers, so they can't dodge the cap.
            self.assertEqual(client().get("/api/home", headers={"x-forwarded-for": "1.2.3.4"}).status_code, 429)
            with mock.patch.dict(os.environ, {"VERCEL": "1"}):
                there = {"x-vercel-forwarded-for": "203.0.113.9"}
                self.assertEqual([client().get("/api/home", headers=there).status_code for _ in range(4)],
                                 [200, 200, 200, 429])
                self.assertEqual(client().get("/api/home", headers={"x-forwarded-for": "198.51.100.7, 10.0.0.1"}).status_code,
                                 200)
        stored = str([dict(r) for r in self.rows("select * from rate")])
        for raw in ("203.0.113.9", "198.51.100.7", "testclient"):
            self.assertNotIn(raw, stored)  # only a hash of the address

    def age(self, user, days):
        then = time.time_ns() // 1000 - days * DAY_US
        with store.db() as c:
            c.execute("update profiles set created=? where id=?", (then, user))
            c.execute("update sessions set created=?, seen=? where user_id=?", (then, then, user))

    def test_guests_who_saved_nothing_are_forgotten_after_a_week(self):
        a = self.user("aanya")
        t = self.trip(a)
        browsers = {name: client() for name in ("empty", "recent", "trip", "seat", "prefs", "name", "dna", "block")}
        for c in browsers.values():
            c.get("/api/home")
        self.trip(browsers["trip"])
        browsers["seat"].post("/api/join/" + t["invite"])
        browsers["prefs"].post("/api/profile", json=dict(home="Pune"))
        browsers["name"].post("/api/profile", json=dict(name="Meera"))
        own = self.trip(browsers["dna"])
        self.act(browsers["dna"], own, "learn", feedback="Too rushed")
        pid = self.gem(a)
        browsers["block"].post("/api/posts/" + pid, json={"op": "block"})
        ids = {name: self.user_id(c) for name, c in browsers.items()}
        with store.db() as c:  # the dna guest keeps only its learned pace
            c.execute("delete from access where user_id=?", (ids["dna"],))
            c.execute("delete from trips where owner=?", (ids["dna"],))
        with store.db() as c:
            c.execute("insert into profiles(id, name, dna, legacy) values(?,?,?,?)", ("legacy-id", "Traveller", "{}", 1))
        for name, user in ids.items():
            if name != "recent":
                self.age(user, 8)
        account = self.user_id(a)
        self.age(account, 400)
        self.age(ids["recent"], 6)
        self.assertEqual(accounts.prune(), 1)
        left = {r["id"] for r in self.rows("select id from profiles")}
        self.assertNotIn(ids["empty"], left)
        self.assertTrue({ids[n] for n in ids if n != "empty"} | {"legacy-id", account} <= left)
        self.assertEqual(self.rows("select 1 from sessions where user_id=?", ids["empty"]), [])
        # The forgotten browser simply starts over as a new guest.
        h = browsers["empty"].get("/api/home")
        self.assertEqual((h.status_code, h.json()["trips"]), (200, []))
        self.assertEqual(accounts.prune(), 0)

    def test_the_prune_command(self):
        with mock.patch.object(accounts, "prune", return_value=4) as prune, mock.patch("sys.stdout", io.StringIO()) as out:
            accounts.main(["prune"])
        prune.assert_called_once_with()
        self.assertIn("4", out.getvalue())

    def test_the_prune_runs_at_most_hourly_per_instance(self):
        with mock.patch.object(accounts, "_prune_at", [0.0]):
            self.assertTrue(accounts.prune_due(now=10_000.0))
            self.assertFalse(accounts.prune_due(now=10_000.0 + 3599))
            self.assertTrue(accounts.prune_due(now=10_000.0 + 3601))
        with store.db() as c:  # and across instances, once an hour in all
            c.execute("delete from meta where key=?", ("pruned",))
            now = time.time_ns() // 1000
            self.assertTrue(accounts.claim_prune(c, now))
            self.assertFalse(accounts.claim_prune(c, now + 3599 * 1_000_000))
            self.assertTrue(accounts.claim_prune(c, now + 3601 * 1_000_000))
        calls = []
        with mock.patch.object(accounts, "_prune_at", [0.0]), \
                mock.patch.object(accounts, "prune", lambda: calls.append(1) or 0):
            with store.db() as c:
                c.execute("delete from meta where key=?", ("pruned",))
            for _ in range(3):
                client().get("/api/home")
        self.assertEqual(calls, [1])

    def test_a_failing_prune_never_breaks_a_request(self):
        def boom():
            raise RuntimeError("database hiccup")
        with mock.patch.object(accounts, "_prune_at", [0.0]), mock.patch.object(accounts, "prune", boom):
            with store.db() as c:
                c.execute("delete from meta where key=?", ("pruned",))
            with self.assertLogs("triptribe", "ERROR"):
                self.assertEqual(client().get("/api/home").status_code, 200)


# 4. Blocks and discoverability -------------------------------------------------------------------

class BlockAndPrivacyTests(Base):
    def test_unblock_only_undoes_your_own_block(self):
        a = self.user("asha", privacy=dict(discoverable="nobody"))
        b, c = self.user("bobby"), self.user("carl")
        self.assertEqual(a.post("/api/tribe", json=dict(username="bobby", op="block")).json(), {"ok": True, "blocked": True})
        unknown = b.post("/api/tribe", json=dict(username="ghost", op="unblock"))
        self.assertEqual((unknown.status_code, unknown.json()["detail"]), (404, "No one goes by @ghost here."))
        for who in (b, c):
            r = who.post("/api/tribe", json=dict(username="asha", op="unblock"))
            self.assertEqual((r.status_code, r.json()), (404, {"detail": "No one goes by @asha here."}))
        self.assertEqual(b.get("/api/users/asha").status_code, 404)  # Asha's block still stands
        r = a.post("/api/tribe", json=dict(username="bobby", op="unblock"))
        self.assertEqual(r.json(), {"ok": True, "blocked": False})
        self.assertEqual(b.get("/api/users/asha").status_code, 200)
        self.assertEqual(a.post("/api/tribe", json=dict(username="bobby", op="unblock")).status_code, 404)

    def test_tribe_ops_show_no_card_for_people_you_cannot_find(self):
        self.user("hidden", privacy=dict(discoverable="tribe"))
        self.people["hidden"].post("/api/profile", json=dict(home="Pune"))
        s = self.user("stranger")
        out = s.post("/api/tribe", json=dict(username="hidden", op="request")).json()
        self.assertEqual(out, dict(username="hidden", relation="requested"))
        out = s.post("/api/tribe", json=dict(username="hidden", op="cancel")).json()
        self.assertEqual(out, dict(username="hidden", relation="none"))
        self.user("open")
        card = s.post("/api/tribe", json=dict(username="open", op="request")).json()
        self.assertEqual(card, dict(username="open", name="Open", avatar=None, home=None, relation="requested"))
        self.connect("hidden", "stranger")  # in their tribe now, so findable
        out = s.post("/api/tribe", json=dict(username="hidden", op="remove")).json()
        self.assertEqual(out, dict(username="hidden", relation="none"))  # the card shows only who you could find

    def test_discoverable_nobody_takes_no_tribe_requests_from_strangers(self):
        h = self.user("hidden", privacy=dict(discoverable="nobody"))
        s = self.user("stranger")
        r = s.post("/api/tribe", json=dict(username="hidden", op="request"))
        self.assertEqual((r.status_code, r.json()["detail"]), (403, "@hidden isn't taking tribe requests."))
        self.assertEqual(self.rows("select count(*) as n from tribe")[0]["n"], 0)
        self.assertEqual(h.get("/api/activity").json(), [])
        # They can still ask you, and asking back accepts.
        self.assertEqual(h.post("/api/tribe", json=dict(username="stranger", op="request")).status_code, 200)
        r = s.post("/api/tribe", json=dict(username="hidden", op="request"))
        self.assertEqual((r.status_code, r.json()["relation"]), (200, "tribe"))
        # Trip invites follow add_to_trips on its own.
        t = self.trip(self.user("organiser"))
        self.assertEqual(self.people["organiser"].post(f"/api/trips/{t['id']}/add", json=dict(username="hidden")).status_code, 200)
        h.post("/api/profile", json=dict(privacy=dict(add_to_trips="nobody")))
        t2 = self.trip(self.people["organiser"], "Kochi")
        self.assertEqual(self.people["organiser"].post(f"/api/trips/{t2['id']}/add", json=dict(username="hidden")).status_code, 403)


# 5. Sharing a trip to the feed ------------------------------------------------------------------

class TripShareTests(Base):
    def test_only_the_organiser_can_post_a_trip_to_the_feed(self):
        a, b = self.user("org"), self.user("mem")
        t = self.trip(a, "Kochi", members=("Org", "Mem"))
        t = self.act(a, t, "photo", src=data_url()).json()
        self.assertEqual(b.post("/api/join/" + t["invite"]).status_code, 200)
        for body in ({}, {"photos": True}):
            r = b.post(f"/api/trips/{t['id']}/share", json=body)
            self.assertEqual(r.status_code, 403)
            self.assertEqual(r.json()["detail"], "Only the trip's organiser can share it to the Tribe.")
        self.assertEqual(self.titles(client()), [])
        self.assertEqual(self.rows("select count(*) as n from media")[0]["n"], 0)
        self.assertEqual(a.post(f"/api/trips/{t['id']}/share", json={"photos": True}).status_code, 200)


# Minor fixes -------------------------------------------------------------------------------------

class MergeTests(Base):
    def test_merging_a_guest_moves_trip_versions_on(self):
        a = self.user("aanya")
        t = self.trip(a)
        guest = client()
        guest.post("/api/join/" + t["invite"])
        stale = guest.get("/api/trips/" + t["id"]).json()
        self.act(guest, stale, "claim", member="Bea")
        stale = guest.get("/api/trips/" + t["id"]).json()
        a.post("/api/auth/signout")
        guest.post("/api/auth/dev", json=dict(name="Aanya", username="aanya"))
        fresh = guest.get("/api/trips/" + t["id"]).json()
        self.assertGreater(fresh["version"], stale["version"])  # an edit made before the merge can't undo it
        self.assertEqual(self.act(guest, stale, "note", text="Late").status_code, 409)


class SessionTests(Base):
    def set_seen(self, c, days_ago):
        then = time.time_ns() // 1000 - days_ago * DAY_US
        with store.db() as db:
            db.execute("update sessions set seen=?, created=? where token=?", (then, then,
                                                                               accounts.token_key(c.cookies["tt_session"])))
        return then

    def test_sessions_end_after_180_days_without_use(self):
        a = self.user("aanya")
        self.set_seen(a, 181)
        h = a.get("/api/home")
        self.assertIsNone(h.json()["account"])
        self.assertIn("set-cookie", h.headers)

    def test_using_a_session_keeps_it_alive(self):
        a = self.user("aanya")
        then = self.set_seen(a, 179)
        r = a.get("/api/home")
        self.assertEqual(r.json()["account"]["username"], "aanya")
        self.assertIn("max-age=31536000", r.headers["set-cookie"].lower())  # the cookie slides too
        seen = self.rows("select seen from sessions where token=?", accounts.token_key(a.cookies["tt_session"]))[0]["seen"]
        self.assertGreater(seen, then + 170 * DAY_US)
        self.assertNotIn("set-cookie", a.get("/api/home").headers)  # once a day is enough

    def test_guest_sessions_never_expire_with_their_trips(self):
        guest = client()
        t = self.trip(guest)
        self.set_seen(guest, 400)
        self.assertEqual([x["id"] for x in guest.get("/api/home").json()["trips"]], [t["id"]])

    def test_sign_out_of_every_device(self):
        a, phone = self.user("aanya"), client()
        phone.post("/api/auth/dev", json=dict(name="Aanya", username="aanya"))
        b = self.user("bea")
        r = a.post("/api/auth/signout", json={"everywhere": True})
        self.assertEqual(r.json(), {"ok": True})
        self.assertIsNone(a.get("/api/home").json()["account"])
        self.assertIsNone(phone.get("/api/home").json()["account"])
        self.assertEqual(b.get("/api/home").json()["account"]["username"], "bea")
        aanya = self.rows("select id from profiles where username=?", "aanya")[0]["id"]
        self.assertEqual(self.rows("select 1 from sessions where user_id=?", aanya), [])
        # A plain sign-out still ends only this device.
        a.post("/api/auth/dev", json=dict(name="Aanya", username="aanya"))
        phone.post("/api/auth/dev", json=dict(name="Aanya", username="aanya"))
        a.post("/api/auth/signout")
        self.assertEqual(phone.get("/api/home").json()["account"]["username"], "aanya")


class UploadLimitTests(unittest.TestCase):
    def test_the_pixel_cap_is_about_24_megapixels(self):
        self.assertLessEqual(Image.MAX_IMAGE_PIXELS, 24_000_000)
        self.assertGreaterEqual(Image.MAX_IMAGE_PIXELS, 20_000_000)

    def test_large_jpegs_decode_reduced(self):
        raw = jpeg((4000, 3000))
        small = media.decode(raw, target=256)
        self.assertEqual(small.size, (500, 375))  # an eighth, straight from the decoder, still above 256
        self.assertEqual(media.decode(raw, target=1000).size, (2000, 1500))
        self.assertEqual(media.decode(raw, target=1600).size, (4000, 3000))  # never below what's needed
        self.assertEqual(media.decode(jpeg((300, 200))).size, (300, 200))


class DeployFileTests(unittest.TestCase):
    def test_pyjwt_is_pinned_past_the_advisory(self):
        lines = [l for l in (ROOT / "requirements.txt").read_text().splitlines() if l.lower().startswith("pyjwt")]
        self.assertEqual(len(lines), 1)
        self.assertIn(">=2.10.1", lines[0])

    def test_vercelignore_keeps_the_upload_small(self):
        rules = [l.strip() for l in (ROOT / ".vercelignore").read_text().splitlines()
                 if l.strip() and not l.startswith("#")]
        for needed in ("data/", ".claude/", "tests/", "docs/", "node_modules/", "/*.mp4", "/*.jpeg", "/*.pdf"):
            self.assertIn(needed, rules)
        for kept in ("backend", "api", "web", "package.json", "package-lock.json", "build.cjs", "requirements.txt",
                     "vercel.json"):
            self.assertFalse(any(r.strip("/") == kept or r.startswith(kept + "/") for r in rules), kept)
        big = [p.name for p in ROOT.iterdir() if p.is_file() and p.stat().st_size > 1_000_000]
        for name in big:
            self.assertTrue(any(Path(name).match(r.lstrip("/")) for r in rules), name)


if __name__ == "__main__":
    unittest.main()
