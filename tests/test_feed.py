"""The Tribe feed: photo and trip posts, visibility, likes, comments, copying a trip and stories."""
import base64
import io
import unittest
from pathlib import Path
from unittest import mock
from tt_support import isolate
from fastapi.testclient import TestClient
from PIL import Image
from backend import app as module, accounts, media, moderate
from backend.util import LIMITS


def client():
    return TestClient(module.app)


def photo_bytes(color="red", size=(320, 240)):
    out = io.BytesIO()
    Image.new("RGB", size, color).save(out, "JPEG")
    return out.getvalue()


def data_url(color="green"):
    return "data:image/jpeg;base64," + base64.b64encode(photo_bytes(color)).decode()


class Base(unittest.TestCase):
    def setUp(self):
        isolate(self)
        self.people = {}

    def user(self, username, **profile):
        c = client()
        r = c.post("/api/auth/dev", json=dict(name=username.title(), username=username))
        self.assertEqual(r.status_code, 200, r.text)
        if profile:
            c.post("/api/profile", json=profile)
        self.people[username] = c
        return c

    def connect(self, a, b):
        self.people[a].post("/api/tribe", json=dict(username=b, op="request"))
        self.people[b].post("/api/tribe", json=dict(username=a, op="accept"))

    def upload(self, c, color="red"):
        r = c.post("/api/media", content=photo_bytes(color), headers={"content-type": "image/jpeg"})
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def photo_post(self, c, city="Kochi", n=1, **extra):
        ids = [self.upload(c)["id"] for _ in range(n)]
        r = c.post("/api/community", json=dict(city=city, kind="photo", text="Golden hour", photos=ids, **extra))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["id"]

    def gem(self, c, city="Kochi", title="Quiet ghat", **extra):
        r = c.post("/api/community", json=dict(city=city, kind="Hidden gem", title=title, text="Go early",
                                               date="2026-12-01", **extra))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()["id"]

    def feed(self, c, **params):
        r = c.get("/api/feed", params=dict(dict(city="Kochi", scope="city"), **params))
        self.assertEqual(r.status_code, 200, r.text)
        return r.json()

    def titles(self, c, **params):
        return [p["title"] or p["text"] for p in self.feed(c, **params)["posts"]]

    def trip(self, c, city="Jaipur"):
        r = c.post("/api/trips", json=dict(city=city, date="2026-12-20", members=["Ali", "Bea"], interests=["Heritage"],
                                           pace="Packed"))
        return c.get("/api/trips/" + r.json()["id"]).json()


class PhotoPostTests(Base):
    def test_a_photo_post_in_the_city_feed(self):
        a = self.user("aanya")
        ids = [self.upload(a, color)["id"] for color in ("red", "blue")]
        r = a.post("/api/community", json=dict(city="Kochi", kind="photo", text="Golden hour", place="kochi-1", photos=ids))
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["review"], "visible")
        post = self.feed(client())["posts"][0]
        self.assertEqual({k: post[k] for k in ("kind", "city", "text", "place", "likes", "liked", "comments", "mine",
                                               "visibility", "author")},
                         dict(kind="photo", city="Kochi", text="Golden hour", place="kochi-1", likes=0, liked=False,
                              comments=0, mine=False, visibility="city",
                              author=dict(username="aanya", name="Aanya", avatar=None)))
        self.assertEqual(len(post["photos"]), 2)
        self.assertEqual(set(post["photos"][0]), {"url", "thumb", "w", "h"})
        self.assertEqual(client().get(post["photos"][1]["thumb"]).status_code, 200)
        self.assertIsInstance(post["at"], int)
        self.assertTrue(self.feed(a)["posts"][0]["mine"])

    def test_photos_belong_to_their_uploader_and_one_post(self):
        a, b = self.user("aanya"), self.user("bea")
        mine = self.upload(a)["id"]
        r = b.post("/api/community", json=dict(city="Kochi", kind="photo", photos=[mine]))
        self.assertEqual(r.status_code, 403)
        self.assertEqual(a.post("/api/community", json=dict(city="Kochi", kind="photo", photos=[mine])).status_code, 200)
        self.assertEqual(a.post("/api/community", json=dict(city="Kochi", kind="photo", photos=[mine])).status_code, 403)
        again = self.upload(a)["id"]
        for refs in ([again, again], [self.upload(a)["id"] for _ in range(7)], "abc", [7]):
            self.assertIn(a.post("/api/community", json=dict(city="Kochi", kind="photo", photos=refs)).status_code,
                          (400, 403), refs)
        self.assertEqual(a.post("/api/community", json=dict(city="Kochi", kind="photo", photos=[])).status_code, 400)
        # Objects from /api/media can be passed back as they came.
        item = self.upload(a)
        self.assertEqual(a.post("/api/posts", json=dict(city="Kochi", kind="photo", photos=[item])).status_code, 200)

    def test_guests_need_an_account_to_post_and_keep_the_posts_they_made_before(self):
        guest = client()
        self.assertEqual(guest.post("/api/community", json=dict(city="Kochi", kind="photo", photos=["x"])).status_code, 401)
        for visibility in ("city", "tribe"):
            r = guest.post("/api/community", json=dict(city="Kochi", kind="Hidden gem", title="T", text="x", date="2026-12-01",
                                                       visibility=visibility))
            self.assertEqual(r.status_code, 401)
        # A post a guest made before posting needed an account still shows, by its host's name.
        with mock.patch("backend.feed.require_account", lambda c, user, doing="": accounts.profile(c, user)):
            self.gem(guest)
        post = guest.get("/api/community/Kochi").json()[0]
        self.assertEqual((post["author"], post["mine"], post["host"]), (dict(username=None, name="Traveller", avatar=None), True, "Traveller"))

    def test_existing_kinds_can_carry_photos(self):
        a = self.user("aanya")
        pid = a.post("/api/community", json=dict(city="Kochi", kind="Hidden gem", title="Rooftop", text="Climb up",
                                                 date="2026-12-01", photos=[self.upload(a)["id"]])).json()["id"]
        self.assertEqual(len(a.get("/api/posts/" + pid).json()["post"]["photos"]), 1)

    def test_moderation_of_posts(self):
        a = self.user("aanya")
        bad = dict(city="Kochi", kind="Hidden gem", title="Rooftop", text="what a bitch of a climb", date="2026-12-01")
        self.assertEqual(a.post("/api/community", json=bad).status_code, 400)
        r = a.post("/api/community", json=dict(bad, text="Tickets at www.cheap-tix.com"))
        self.assertEqual(r.json()["review"], "pending")
        self.assertEqual(self.titles(client()), [])
        self.assertEqual(self.feed(a)["posts"][0]["review"], "pending")

    def test_posting_is_rate_limited(self):
        a = self.user("aanya")
        with mock.patch.dict(LIMITS, {"post": (2, 3600)}):
            self.gem(a)
            self.gem(a)
            r = a.post("/api/community", json=dict(city="Kochi", kind="Hidden gem", title="T", text="x", date="2026-12-01"))
            self.assertEqual(r.status_code, 429)


class VisibilityTests(Base):
    def test_tribe_posts_reach_the_tribe_only(self):
        a, b, c = self.user("aanya"), self.user("bea"), self.user("carol")
        self.connect("aanya", "bea")
        pid = self.gem(a, title="Just for you", visibility="tribe")
        self.gem(c, city="Jaipur", title="Carol in Jaipur")
        self.assertEqual(self.titles(b), ["Just for you"])
        self.assertEqual(self.titles(c), [])
        self.assertEqual(c.get("/api/community/Kochi").json(), [])
        self.assertEqual(self.titles(client()), [])
        for path, body in (("/api/posts/" + pid, None), (f"/api/posts/{pid}/like", {"on": True}),
                           (f"/api/posts/{pid}/comments", {"text": "Hi"}), (f"/api/posts/{pid}/copy", {})):
            r = c.post(path, json=body) if body is not None else c.get(path)
            self.assertEqual(r.status_code, 404, path)
        self.assertEqual(self.titles(b, scope="tribe", city=""), ["Just for you"])
        self.assertEqual(self.titles(c, scope="tribe", city=""), ["Carol in Jaipur"])  # yours, from any city
        self.connect("aanya", "carol")
        self.assertEqual(self.titles(a, scope="tribe", city=""), ["Carol in Jaipur", "Just for you"])

    def test_blocked_authors_disappear(self):
        a, b = self.user("aanya"), self.user("bea")
        pid = self.gem(a)
        b.post("/api/posts/" + pid, json={"op": "block"})
        self.assertEqual(self.titles(b), [])
        self.assertEqual(self.titles(a), ["Quiet ghat"])
        self.assertEqual(b.get("/api/posts/" + pid).status_code, 404)
        self.gem(b, title="Bea's gem")
        self.assertEqual(self.titles(a), ["Quiet ghat"])

    def test_feed_arguments(self):
        a = self.user("aanya")
        self.assertEqual(a.get("/api/feed", params=dict(city="Atlantis")).status_code, 400)
        self.assertEqual(a.get("/api/feed", params=dict(city="Kochi", scope="world")).status_code, 400)
        self.assertEqual(a.get("/api/feed", params=dict(city="Kochi", cursor="nope")).status_code, 400)
        self.assertEqual(client().get("/api/feed", params=dict(scope="tribe")).status_code, 401)
        self.assertEqual(self.feed(a), dict(posts=[], cursor=None))


class PagingTests(Base):
    def test_pages_of_twenty_newest_first(self):
        a = self.user("aanya")
        with mock.patch.dict(LIMITS, {"post": (100, 3600)}):
            for i in range(45):
                self.gem(a, title=f"Post {i:02d}")
        seen, cursor, pages = [], None, 0
        while True:
            page = self.feed(a, **({"cursor": cursor} if cursor else {}))
            seen += [p["title"] for p in page["posts"]]
            pages += 1
            cursor = page["cursor"]
            if not cursor:
                break
        self.assertEqual(seen, [f"Post {i:02d}" for i in range(44, -1, -1)])
        self.assertEqual(pages, 3)

    def test_hidden_posts_do_not_cut_a_page_short(self):
        a, b = self.user("aanya"), self.user("bea")
        with mock.patch.dict(LIMITS, {"post": (200, 3600)}):
            for i in range(25):
                self.gem(a, title=f"Visible {i:02d}")
            for i in range(70):
                self.gem(b, title=f"Tribe only {i}", visibility="tribe")
        page = self.feed(client())
        self.assertEqual(len(page["posts"]), 20)
        rest = self.feed(client(), cursor=page["cursor"])
        self.assertEqual([p["title"] for p in rest["posts"]], [f"Visible {i:02d}" for i in range(4, -1, -1)])
        self.assertIsNone(rest["cursor"])


class LikeAndCommentTests(Base):
    def setUp(self):
        super().setUp()
        self.a, self.b = self.user("aanya"), self.user("bea")
        self.pid = self.photo_post(self.a)

    def test_likes(self):
        path = f"/api/posts/{self.pid}/like"
        self.assertEqual(self.b.post(path, json={"on": True}).json(), dict(likes=1, liked=True))
        self.assertEqual(self.b.post(path, json={"on": True}).json(), dict(likes=1, liked=True))
        self.assertEqual(self.a.post(path, json={"on": True}).json(), dict(likes=2, liked=True))
        post = self.feed(self.b)["posts"][0]
        self.assertEqual((post["likes"], post["liked"]), (2, True))
        items = self.a.get("/api/activity").json()
        self.assertEqual([(i["kind"], i["actor"]["username"]) for i in items], [("like", "bea")])
        self.assertEqual(items[0]["target"]["post"], self.pid)
        self.assertTrue(items[0]["target"]["thumb"].endswith("-640.webp"))
        self.assertEqual(self.b.post(path, json={"on": False}).json(), dict(likes=1, liked=False))
        self.assertEqual(self.a.get("/api/activity").json(), [])
        self.assertEqual(client().post(path, json={"on": True}).status_code, 401)
        self.assertEqual(self.b.post(path, json={"on": "yes"}).status_code, 400)
        self.assertEqual(self.b.post("/api/posts/nope/like", json={"on": True}).status_code, 404)

    def test_comments(self):
        path = f"/api/posts/{self.pid}/comments"
        r = self.b.post(path, json={"text": "  Stunning light!  "})
        self.assertEqual(r.status_code, 200, r.text)
        out = r.json()
        self.assertEqual(out["comments"], 1)
        self.assertEqual({k: out["comment"][k] for k in ("text", "mine", "can_delete", "review", "author")},
                         dict(text="Stunning light!", mine=True, can_delete=True, review="visible",
                              author=dict(username="bea", name="Bea", avatar=None)))
        self.a.post(path, json={"text": "Thank you"})
        detail = self.a.get("/api/posts/" + self.pid).json()
        self.assertEqual(detail["post"]["comments"], 2)
        self.assertEqual([(x["text"], x["mine"], x["can_delete"]) for x in detail["comments"]],
                         [("Stunning light!", False, True), ("Thank you", True, True)])
        theirs = self.b.get("/api/posts/" + self.pid).json()["comments"]
        self.assertEqual([x["can_delete"] for x in theirs], [True, False])
        item = self.a.get("/api/activity").json()[0]
        self.assertEqual((item["kind"], item["target"]["text"], item["target"]["post"]), ("comment", "Stunning light!", self.pid))
        # Delete: your own, or anything on your post; nobody else's.
        carol = self.user("carol")
        self.assertEqual(carol.post(f"/api/comments/{theirs[1]['id']}", json={"op": "delete"}).status_code, 403)
        self.assertEqual(self.b.post(f"/api/comments/{theirs[1]['id']}", json={"op": "delete"}).status_code, 403)
        self.assertEqual(self.a.post(f"/api/comments/{theirs[0]['id']}", json={"op": "delete"}).json(),
                         dict(ok=True, comments=1))
        self.assertEqual(self.a.get("/api/activity").json(), [])
        self.assertEqual(self.a.post(f"/api/comments/{theirs[1]['id']}", json={"op": "delete"}).json()["comments"], 0)
        self.assertEqual(self.a.post(f"/api/comments/{theirs[1]['id']}", json={"op": "delete"}).status_code, 404)
        self.assertEqual(self.a.post(f"/api/comments/{theirs[1]['id']}", json={"op": "edit"}).status_code, 400)

    def test_comment_rules(self):
        path = f"/api/posts/{self.pid}/comments"
        self.assertEqual(client().post(path, json={"text": "hi"}).status_code, 401)
        for text in ("", "x" * 501, None, "you are a chutiya"):
            self.assertEqual(self.b.post(path, json={"text": text}).status_code, 400, text)
        held = self.b.post(path, json={"text": "Book at www.cheap-tix.com"}).json()
        self.assertEqual(held["comment"]["review"], "pending")
        self.assertEqual(self.a.get("/api/posts/" + self.pid).json()["comments"], [])
        self.assertEqual(len(self.b.get("/api/posts/" + self.pid).json()["comments"]), 1)
        self.assertEqual(self.a.get("/api/activity").json(), [])
        with mock.patch.dict(LIMITS, {"comment": (1, 600)}):
            self.assertEqual(self.b.post(path, json={"text": "One"}).status_code, 429)  # the held one counted

    def test_the_moderation_command(self):
        def run(*argv):
            out = io.StringIO()
            with mock.patch("sys.argv", ["moderate", *argv]), mock.patch("sys.stdout", out):
                moderate.main()
            return out.getvalue()
        cid = self.b.post(f"/api/posts/{self.pid}/comments", json={"text": "Book at www.cheap-tix.com"}).json()["comment"]["id"]
        held = self.a.post("/api/community", json=dict(city="Kochi", kind="Hidden gem", title="Tix", date="2026-12-01",
                                                       text="See www.cheap-tix.com")).json()["id"]
        listing = run("list")
        self.assertIn(cid, listing)
        self.assertIn(held, listing)
        run("approve", cid)
        self.assertEqual(len(self.a.get("/api/posts/" + self.pid).json()["comments"]), 1)
        self.assertEqual([i["kind"] for i in self.a.get("/api/activity").json()], ["comment"])
        run("approve", held)
        self.assertEqual(self.b.get(f"/api/posts/{held}").status_code, 200)
        run("remove", cid)
        self.assertEqual((self.a.get("/api/posts/" + self.pid).json()["comments"], self.a.get("/api/activity").json()), ([], []))
        run("remove", self.pid)
        self.assertEqual(self.a.get("/api/posts/" + self.pid).status_code, 404)
        self.assertEqual(run("list"), "")

    def test_blocked_commenters_are_hidden(self):
        self.b.post(f"/api/posts/{self.pid}/comments", json={"text": "Nice"})
        self.a.post("/api/tribe", json=dict(username="bea", op="block"))
        self.assertEqual(self.a.get("/api/posts/" + self.pid).json()["comments"], [])

    def test_deleting_a_post_removes_everything_with_it(self):
        self.b.post(f"/api/posts/{self.pid}/like", json={"on": True})
        self.b.post(f"/api/posts/{self.pid}/comments", json={"text": "Nice"})
        url = self.feed(self.a)["posts"][0]["photos"][0]["url"]
        self.assertEqual(self.b.post("/api/posts/" + self.pid, json={"op": "delete"}).status_code, 403)
        self.assertEqual(self.a.post("/api/posts/" + self.pid, json={"op": "delete"}).json(), {"ok": True})
        self.assertEqual(self.feed(self.a)["posts"], [])
        self.assertEqual(self.a.get("/api/activity").json(), [])
        self.assertEqual(self.a.get(url).status_code, 404)
        self.assertEqual(list(media.ROOT.rglob("*.webp")), [])


class TripPostTests(Base):
    def test_share_and_copy_a_trip(self):
        a, b = self.user("aanya"), self.user("bea")
        t = self.trip(a)
        t = a.post(f"/api/trips/{t['id']}/action", json=dict(version=t["version"], op="expense", paise=5000, payer="Ali",
                                                            participants=["Ali", "Bea"], name="Lunch")).json()
        r = a.post(f"/api/trips/{t['id']}/share", json=dict(text="Two days of forts"))
        self.assertEqual(r.status_code, 200, r.text)
        post = r.json()["post"]
        snap = post["trip"]
        self.assertEqual((post["kind"], post["city"], post["title"], post["text"]), ("trip", "Jaipur", "Jaipur journal", "Two days of forts"))
        self.assertEqual((snap["days"], snap["pace"], snap["interests"]), (2, "Packed", ["Heritage"]))
        self.assertEqual(snap["cover"], "/photos/jaipur-800.webp")
        self.assertTrue((Path(module.__file__).resolve().parents[1] / "web/public" / snap["cover"][1:]).is_file())
        self.assertEqual(snap["stops"], [s["id"] for day in t["days"] for s in day])
        for private in ("Ali", "Bea", "Lunch", "expenses", "members", "invite"):
            self.assertNotIn(private, str(post))
        self.assertEqual(self.titles(b, city="Jaipur"), ["Jaipur journal"])
        r = b.post(f"/api/posts/{post['id']}/copy", json={"date": "2027-01-15"})
        self.assertEqual(r.status_code, 200, r.text)
        mine = b.get("/api/trips/" + r.json()["id"]).json()
        self.assertEqual((mine["city"], mine["duration"], mine["pace"], mine["interests"], mine["date"], mine["members"],
                          mine["me"], mine["owner"], mine["expenses"]),
                         ("Jaipur", 2, "Packed", ["Heritage"], "2027-01-15", ["Bea"], "Bea", True, []))
        self.assertEqual([[s["id"] for s in d] for d in mine["days"]], [[s["id"] for s in d] for d in t["days"]])
        guest = client()
        self.assertEqual(guest.post(f"/api/posts/{post['id']}/copy", json={}).status_code, 200)  # guests can copy
        self.assertEqual(guest.post(f"/api/posts/{post['id']}/copy", json={"date": "soon"}).status_code, 400)

    def test_share_rules(self):
        a, b = self.user("aanya"), self.user("bea")
        t = self.trip(a)
        self.assertEqual(b.post(f"/api/trips/{t['id']}/share", json={}).status_code, 404)
        guest = client()
        gt = self.trip(guest)
        self.assertEqual(guest.post(f"/api/trips/{gt['id']}/share", json={}).status_code, 401)
        self.assertEqual(a.post(f"/api/trips/{t['id']}/share", json=dict(visibility="world")).status_code, 400)
        pid = self.gem(a)
        self.assertEqual(b.post(f"/api/posts/{pid}/copy", json={}).status_code, 400)
        r = a.post(f"/api/trips/{t['id']}/share", json=dict(visibility="tribe"))
        self.assertEqual(r.json()["post"]["visibility"], "tribe")
        self.assertEqual(self.titles(b, city="Jaipur"), [])

    def test_journal_photos_come_along_when_asked(self):
        a = self.user("aanya")
        t = self.trip(a)
        for color in ("green", "blue"):
            t = a.post(f"/api/trips/{t['id']}/action", json=dict(version=t["version"], op="photo", src=data_url(color))).json()
        plain = a.post(f"/api/trips/{t['id']}/share", json={}).json()["post"]
        self.assertEqual(plain["photos"], [])
        post = a.post(f"/api/trips/{t['id']}/share", json={"photos": True}).json()["post"]
        self.assertEqual(len(post["photos"]), 2)
        self.assertEqual(post["trip"]["cover"], post["photos"][0]["thumb"])
        self.assertEqual(a.get(post["photos"][0]["url"]).status_code, 200)
        self.assertNotIn("data:", str(post))


class StoryTests(Base):
    def share_story(self, c, city="Jaipur", visibility=None):
        t = self.trip(c, city)
        body = dict(version=t["version"], op="share", **({"visibility": visibility} if visibility else {}))
        return c.post(f"/api/trips/{t['id']}/action", json=body).json()["story"]

    def test_story_bubbles(self):
        a, b, c = self.user("aanya"), self.user("bea"), self.user("carol")
        self.user("quiet", privacy=dict(discoverable="nobody"))
        self.connect("aanya", "bea")
        mine = self.share_story(a)  # link-only, but always listed for you
        tribe = self.share_story(b, "Kochi", "tribe")
        city = self.share_story(c, visibility="city")
        quiet = self.share_story(self.people["quiet"], visibility="city")  # chose the city, so listed there
        guest_story = self.share_story(client())  # guests share by link only
        out = a.get("/api/stories", params=dict(city="Jaipur")).json()
        self.assertEqual([s["key"] for s in out], [mine, tribe, quiet, city])
        self.assertNotIn(guest_story, [s["key"] for s in out])
        self.assertEqual((out[0]["mine"], out[1]["tribe"], out[1]["author"]["username"], out[2]["author"]["username"]),
                         (True, True, "bea", "quiet"))
        self.assertEqual(set(out[0]), {"key", "city", "title", "author", "mine", "tribe", "at", "visits", "photos",
                                       "visibility"})
        self.assertEqual([s["key"] for s in a.get("/api/stories", params=dict(scope="tribe")).json()], [mine, tribe])
        self.assertEqual([s["key"] for s in a.get("/api/stories", params=dict(scope="city", city="Jaipur")).json()],
                         [mine, quiet, city])
        c.post("/api/tribe", json=dict(username="aanya", op="block"))
        self.assertNotIn(city, [s["key"] for s in a.get("/api/stories", params=dict(city="Jaipur")).json()])
        self.assertEqual(a.get("/api/stories", params=dict(scope="all")).status_code, 400)
        self.assertEqual(a.get("/api/stories", params=dict(city="Atlantis")).status_code, 400)
        self.assertEqual(client().get("/api/stories/" + mine).json()["author"]["username"], "aanya")


if __name__ == "__main__":
    unittest.main()
