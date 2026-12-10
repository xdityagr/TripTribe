"""Sessions, sign-in, the guest-to-account merge, usernames, profile fields, photos and the store."""
import io
import json
import os
import sqlite3
import struct
import tempfile
import time
import unittest
import zlib
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest import mock
from tt_support import isolate, PG_URL
import jwt
from fastapi.testclient import TestClient
from PIL import Image
from backend import app as module, accounts, media, moderate, store
from backend.util import LIMITS

PROJECT = "demo-triptribe"
STYLE = dict(name="Slow wanderer", pace="Relaxed", interests=["Food"])


def client(https=False):
    return TestClient(module.app, base_url="https://testserver" if https else "http://testserver")


def signin(c, username, name=None, **extra):
    r = c.post("/api/auth/dev", json=dict(name=name or username.title(), username=username, **extra))
    assert r.status_code == 200, r.text
    return r.json()


def new_trip(c, city="Kochi", members=("Ali", "Bea", "Chen")):
    r = c.post("/api/trips", json=dict(city=city, date="2026-12-20", members=list(members), interests=["Food"]))
    assert r.status_code == 200, r.text
    return c.get("/api/trips/" + r.json()["id"]).json()


def act(c, t, op, **fields):
    r = c.post(f"/api/trips/{t['id']}/action", json=dict(version=t["version"], op=op, **fields))
    assert r.status_code == 200, r.text
    return r.json()


def photo(size=(300, 200), fmt="JPEG", orientation=None, color="red", camera=None):
    im = Image.new("RGB", size, color)
    im.putpixel((0, 0), (0, 0, 255))  # a blue corner, to see which way up the result is
    exif = Image.Exif()
    if orientation:
        exif[0x0112] = orientation
    if camera:
        exif[0x010F] = camera  # Make
        exif[0x8825] = {1: "N", 2: (12.0, 58.0, 10.0), 3: "E", 4: (77.0, 35.0, 40.0)}  # GPS
    out = io.BytesIO()
    im.save(out, fmt, exif=exif.tobytes()) if (orientation or camera) else im.save(out, fmt)
    return out.getvalue()


def png_header(width, height):
    """A PNG that claims huge dimensions: a decompression bomb, in a few bytes."""
    def chunk(kind, data):
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
    ihdr = struct.pack(">IIBBBBB", width, height, 1, 0, 0, 0, 0)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", zlib.compress(b"\0" * 64)) + chunk(b"IEND", b"")


class Base(unittest.TestCase):
    def setUp(self):
        isolate(self)
        self.a, self.b = client(), client()

    def home(self, c=None):
        return (c or self.a).get("/api/home").json()

    def rows(self, sql, *args):
        with store.db() as c:
            return c.execute(sql, args).fetchall()


class SessionTests(Base):
    def test_a_new_browser_gets_a_random_session_cookie(self):
        r = self.a.get("/api/home")
        cookie = r.headers["set-cookie"]
        for flag in ("tt_session=", "HttpOnly", "SameSite=strict", "Path=/", "Max-Age=31536000"):
            self.assertIn(flag.lower(), cookie.lower())
        self.assertNotIn("secure", cookie.lower())
        token = self.a.cookies["tt_session"]
        self.assertEqual(self.rows("select count(*) as n from profiles")[0]["n"], 1)
        # The cookie is not the profile id, and only its hash is stored.
        self.assertEqual(self.rows("select 1 from profiles where id=?", token), [])
        self.assertEqual(self.rows("select 1 from sessions where token=?", token), [])
        self.assertEqual(len(self.rows("select 1 from sessions where token=?", accounts.token_key(token))), 1)
        # Later requests reuse it and set no new cookie.
        r = self.a.get("/api/home")
        self.assertNotIn("set-cookie", r.headers)
        self.assertEqual(self.rows("select count(*) as n from profiles")[0]["n"], 1)

    def test_secure_cookie_over_https(self):
        r = client(https=True).get("/api/home")
        self.assertIn("secure", r.headers["set-cookie"].lower())
        r = self.a.get("/api/home", headers={"x-forwarded-proto": "https"})
        self.assertIn("secure", r.headers["set-cookie"].lower())

    def test_an_unknown_cookie_starts_a_fresh_guest(self):
        self.a.cookies.set("tt_session", "made-up", domain="testserver.local")
        self.a.get("/api/home")
        self.assertNotEqual(self.a.cookies["tt_session"], "made-up")

    def test_a_legacy_cookie_is_adopted_once(self):
        with store.db() as c:
            c.execute("insert into profiles(id, name, dna, legacy) values(?,?,?,?)", ("legacy-id", "Old friend", "{}", 1))
        self.a.cookies.set("tt_session", "legacy-id", domain="testserver.local")
        r = self.a.get("/api/home")
        self.assertEqual(r.json()["name"], "Old friend")
        self.assertNotIn("set-cookie", r.headers)
        self.assertEqual(self.a.get("/api/home").json()["name"], "Old friend")
        # Signing in rotates the token; the old cookie value must not be adopted again.
        signin(self.a, "oldfriend")
        self.assertNotEqual(self.a.cookies["tt_session"], "legacy-id")
        self.b.cookies.set("tt_session", "legacy-id", domain="testserver.local")
        self.assertEqual(self.home(self.b)["name"], "Traveller")
        self.assertIsNone(self.home(self.b)["account"])

    def test_profiles_made_since_sessions_are_never_adopted_by_id(self):
        self.a.get("/api/home")
        user = self.rows("select id from profiles")[0]["id"]
        self.b.cookies.set("tt_session", user, domain="testserver.local")
        self.b.get("/api/home")
        self.assertEqual(self.rows("select count(*) as n from profiles")[0]["n"], 2)


class DevAuthTests(Base):
    def test_dev_sign_in_links_the_guest_and_keeps_their_trips(self):
        t = new_trip(self.a)
        self.a.post("/api/profile", json=dict(name="Aanya", home="Pune"))
        out = signin(self.a, "Aanya.S", name="Aanya Sharma", email="aanya@example.com")
        self.assertEqual(out["merged"], False)
        self.assertEqual(out["account"]["username"], "aanya.s")
        h = self.home()
        self.assertEqual((h["name"], h["home"], h["trips"][0]["id"]), ("Aanya Sharma", "Pune", t["id"]))
        self.assertEqual(h["account"], dict(username="aanya.s", email="aanya@example.com", provider="dev", avatar=None,
                                            cover=None, bio="", languages=[],
                                            privacy=dict(discoverable="everyone", add_to_trips="everyone")))
        self.assertEqual(self.a.get("/api/trips/" + t["id"]).json()["me"], "Ali")

    def test_dev_sign_in_is_off_unless_asked_for_and_never_on_vercel(self):
        with mock.patch.dict(os.environ, {"TT_DEV_AUTH": "0"}):
            self.assertEqual(self.a.post("/api/auth/dev", json=dict(name="A", username="aaa")).status_code, 404)
            self.assertFalse(self.home()["auth"]["dev"])
        with mock.patch.dict(os.environ, {"TT_DEV_AUTH": "1", "VERCEL": "1"}):
            self.assertEqual(self.a.post("/api/auth/dev", json=dict(name="A", username="aaa")).status_code, 404)
            self.assertFalse(self.home()["auth"]["dev"])
        self.assertTrue(self.home()["auth"]["dev"])

    def test_dev_sign_in_refuses_bad_or_taken_usernames(self):
        signin(self.a, "taken")
        with store.db() as c:
            c.execute("update profiles set firebase_uid=? where username=?", ("google-uid", "taken"))
        self.assertEqual(self.b.post("/api/auth/dev", json=dict(name="B", username="taken")).status_code, 409)
        for bad in ("ab", ".dot", "has space", "admin"):
            self.assertEqual(self.b.post("/api/auth/dev", json=dict(name="B", username=bad)).status_code, 400, bad)
        self.assertEqual(self.b.post("/api/auth/dev", json=dict(username="bbb")).status_code, 400)
        self.assertEqual(self.b.post("/api/auth/dev", json=dict(name="B", username="bbb", email="nope")).status_code, 400)

    def test_signing_out_starts_a_fresh_guest(self):
        new_trip(self.a)
        self.assertEqual(self.a.post("/api/auth/signout").status_code, 400)  # guests have nothing to sign out of
        signin(self.a, "aanya")
        before = self.a.cookies["tt_session"]
        self.assertEqual(self.a.post("/api/auth/signout").status_code, 200)
        self.assertNotEqual(self.a.cookies["tt_session"], before)
        h = self.home()
        self.assertEqual((h["account"], h["trips"], h["name"]), (None, [], "Traveller"))
        self.b.cookies.set("tt_session", before, domain="testserver.local")
        self.assertIsNone(self.home(self.b)["account"])  # the old token is dead
        signin(self.a, "aanya")
        self.assertEqual(len(self.home()["trips"]), 1)


class MergeTests(Base):
    def test_a_guest_signing_in_to_an_existing_account_brings_their_data(self):
        signin(self.a, "aanya")
        self.a.post("/api/profile", json=dict(home="Pune"))
        theirs = new_trip(self.a, "Jaipur")
        # A second browser, as a guest: its own trip, a seat and a vote on the account's trip,
        # a community post with a join request on it, saved prefs and trip dna.
        guest = new_trip(self.b, "Udaipur")
        self.b.post("/api/profile", json=dict(name="Guest me", home="Mumbai", style=STYLE))
        self.assertEqual(self.b.post("/api/join/" + theirs["invite"]).status_code, 200)
        shared = self.b.get("/api/trips/" + theirs["id"]).json()
        shared = act(self.b, shared, "claim", member="Bea")
        place = shared["days"][0][0]["id"]
        shared = act(self.b, shared, "vote", place=place)
        act(self.b, guest, "learn", feedback="Too rushed")
        post = dict(city="Kochi", kind="Join a day", title="Walk", text="Join us", date="2026-12-20", capacity=3)
        c = client()
        signin(c, "carol")
        c.post("/api/community", json=dict(post, title="Carol's walk"))
        carol_post = next(p for p in self.b.get("/api/community/Kochi").json() if p["title"] == "Carol's walk")
        # Guests can no longer post or ask to join, but guests from before that rule still hold both.
        as_before = lambda c, user, doing="": accounts.profile(c, user)  # noqa: E731
        with mock.patch("backend.feed.require_account", as_before):
            self.assertEqual(self.b.post("/api/community", json=post).status_code, 200)
            self.b.post("/api/community/" + carol_post["id"], json={"op": "request"})
        pid = next(p for p in c.get("/api/community/Kochi").json() if p["title"] == "Walk")["id"]
        guest_id = self.rows("select user_id from sessions where token=?",
                             accounts.token_key(self.b.cookies["tt_session"]))[0]["user_id"]
        old_cookie = self.b.cookies["tt_session"]

        out = signin(self.b, "aanya")
        self.assertTrue(out["merged"])
        h = self.home(self.b)
        self.assertEqual({t["id"] for t in h["trips"]}, {theirs["id"], guest["id"]})
        self.assertEqual(h["home"], "Pune")  # the account's own home wins
        self.assertEqual(h["style"], STYLE)  # filled in from the guest
        self.assertEqual(h["dna"]["pace"], "Relaxed")
        self.assertEqual(h["name"], "Aanya")
        self.assertEqual(self.b.get("/api/trips/" + guest["id"]).json()["owner"], True)
        mine = self.b.get("/api/trips/" + theirs["id"]).json()
        self.assertEqual(mine["me"], "Ali")  # the account already sat in Ali's seat; the guest's seat is freed
        self.assertEqual(mine["claims"], {"Ali": True})
        self.assertEqual(mine["votes"][place], [accounts.secrets_hash(
            self.rows("select id from profiles where username=?", "aanya")[0]["id"])])
        posts = self.b.get("/api/community/Kochi").json()
        self.assertTrue(next(p for p in posts if p["id"] == pid)["mine"])
        self.assertEqual(next(p for p in posts if p["title"] == "Carol's walk")["status"], "Requested")
        # The guest is retired: no profile, no sessions, and the old cookie starts over.
        self.assertEqual(self.rows("select 1 from profiles where id=?", guest_id), [])
        self.assertEqual(self.rows("select 1 from access where user_id=?", guest_id), [])
        self.assertEqual(self.rows("select 1 from sessions where user_id=?", guest_id), [])
        stale = client()
        stale.cookies.set("tt_session", old_cookie, domain="testserver.local")
        self.assertEqual(self.home(stale)["trips"], [])
        # Both browsers now see the same account.
        self.assertEqual(self.home(self.a)["trips"], h["trips"])

    def test_the_guest_seat_carries_over_when_the_account_has_none(self):
        t = new_trip(self.a)
        signin(self.b, "bea")
        self.b.post("/api/auth/signout")
        self.b.post("/api/join/" + t["invite"])
        act(self.b, self.b.get("/api/trips/" + t["id"]).json(), "claim", member="Bea")
        signin(self.b, "bea")
        self.assertEqual(self.b.get("/api/trips/" + t["id"]).json()["me"], "Bea")

    def test_signing_in_as_someone_else_never_merges_two_accounts(self):
        signin(self.a, "first")
        new_trip(self.a)
        out = signin(self.a, "second")
        self.assertFalse(out["merged"])
        self.assertEqual(self.home()["trips"], [])
        self.assertEqual(self.home()["account"]["username"], "second")
        signin(self.a, "first")
        self.assertEqual(len(self.home()["trips"]), 1)


def make_key():
    from cryptography import x509
    from cryptography.hazmat.primitives import hashes, serialization
    from cryptography.hazmat.primitives.asymmetric import rsa
    from cryptography.x509.oid import NameOID
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    name = x509.Name([x509.NameAttribute(NameOID.COMMON_NAME, "securetoken")])
    now = datetime.now(timezone.utc)
    cert = (x509.CertificateBuilder().subject_name(name).issuer_name(name).public_key(key.public_key())
            .serial_number(1).not_valid_before(now - timedelta(days=1)).not_valid_after(now + timedelta(days=1))
            .sign(key, hashes.SHA256()))
    return key, cert.public_bytes(serialization.Encoding.PEM).decode()


KEY, CERT = make_key()
OTHER_KEY, _ = make_key()
# Empty counts as unset, so the committed web config applies.
NO_FIREBASE_ENV = dict.fromkeys(("FIREBASE_PROJECT_ID", "FIREBASE_API_KEY", "FIREBASE_AUTH_DOMAIN", "FIREBASE_APP_ID"), "")


class FirebaseTests(Base):
    def setUp(self):
        super().setUp()
        env = mock.patch.dict(os.environ, {"FIREBASE_PROJECT_ID": PROJECT, "FIREBASE_API_KEY": "demo-key"})
        env.start()
        self.addCleanup(env.stop)
        self.fetches = 0

        def certs():
            self.fetches += 1
            return {"k1": CERT}, 3600
        patch = mock.patch.object(accounts, "fetch_certs", certs)
        patch.start()
        self.addCleanup(patch.stop)
        accounts._keys.update(keys={}, until=0.0, fetched=0.0)

    def claims(self, **change):
        now = int(time.time())
        base = dict(iss="https://securetoken.google.com/" + PROJECT, aud=PROJECT, sub="uid-123", iat=now - 5,
                    exp=now + 3600, auth_time=now - 5, email="aanya@gmail.com", email_verified=True,
                    name="Aanya Sharma", firebase=dict(sign_in_provider="google.com"))
        base.update(change)
        return {k: v for k, v in base.items() if v is not None}

    def token(self, key=KEY, kid="k1", alg="RS256", **change):
        return jwt.encode(self.claims(**change), key, algorithm=alg, headers={"kid": kid} if kid else None)

    def sign(self, token, c=None):
        return (c or self.a).post("/api/auth/firebase", json={"idToken": token})

    def test_a_valid_google_token_creates_the_account(self):
        new_trip(self.a)
        r = self.sign(self.token())
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual((r.json()["merged"], r.json()["account"]["provider"], r.json()["account"]["email"]),
                         (False, "google", "aanya@gmail.com"))
        h = self.home()
        self.assertEqual((h["name"], h["account"]["username"], len(h["trips"])), ("Aanya Sharma", None, 1))
        # A later sign-in from another browser merges into the same account.
        new_trip(self.b, "Jaipur")
        r = self.sign(self.token(firebase=dict(sign_in_provider="password")), self.b)
        self.assertTrue(r.json()["merged"])
        self.assertEqual(len(self.home(self.b)["trips"]), 2)
        self.assertEqual(self.fetches, 1)  # certificates are cached

    def test_a_chosen_name_is_kept_over_the_google_name(self):
        self.a.post("/api/profile", json=dict(name="Ani"))
        self.sign(self.token())
        self.assertEqual(self.home()["name"], "Ani")

    def test_bad_tokens_are_refused(self):
        now = int(time.time())
        for token in (self.token(aud="someone-else"), self.token(iss="https://securetoken.google.com/other"),
                      self.token(exp=now - 3600), self.token(sub=None), self.token(sub=""), self.token(sub="x" * 129),
                      self.token(auth_time=now + 3600), self.token(key=OTHER_KEY), self.token(kid="unknown"),
                      self.token(kid=None), jwt.encode(self.claims(), "secret", algorithm="HS256"),
                      jwt.encode(self.claims(), None, algorithm="none"), "not-a-token" * 3, None, 7):
            self.assertEqual(self.sign(token).status_code, 401, token)
        self.assertIsNone(self.home()["account"])

    def test_anonymous_firebase_users_are_refused(self):
        self.assertEqual(self.sign(self.token(firebase=dict(sign_in_provider="anonymous"))).status_code, 400)

    def test_no_project_means_no_sign_in(self):
        with mock.patch.dict(os.environ, NO_FIREBASE_ENV), mock.patch.object(accounts, "committed_web_config", dict):
            self.assertEqual(self.sign(self.token()).status_code, 503)
            self.assertIsNone(self.home()["auth"]["firebase"])

    def test_the_committed_project_is_the_default(self):
        committed = json.loads(accounts.WEB_CONFIG.read_text(encoding="utf-8"))
        self.assertEqual(committed["projectId"], "triptribe-auth")
        real = dict(aud="triptribe-auth", iss="https://securetoken.google.com/triptribe-auth")
        with mock.patch.dict(os.environ, NO_FIREBASE_ENV):
            # Only what the JS SDK needs for sign-in: no storageBucket or messagingSenderId.
            self.assertEqual(self.home()["auth"]["firebase"],
                             {k: committed[k] for k in ("apiKey", "authDomain", "projectId", "appId")})
            self.assertEqual(self.sign(self.token()).status_code, 401)  # issued for another project
            self.assertEqual(self.sign(self.token(**real)).status_code, 200)

    def test_environment_variables_win_over_the_committed_project(self):
        with mock.patch.dict(os.environ, dict(NO_FIREBASE_ENV, FIREBASE_API_KEY="key-2", FIREBASE_APP_ID="1:9:web:9")):
            self.assertEqual(self.home()["auth"]["firebase"], dict(
                apiKey="key-2", authDomain="triptribe-auth.firebaseapp.com", projectId="triptribe-auth", appId="1:9:web:9"))
        # Another project: none of the committed values carry over.
        with mock.patch.dict(os.environ, dict(NO_FIREBASE_ENV, FIREBASE_PROJECT_ID="other-app", FIREBASE_API_KEY="key-3")):
            self.assertEqual(self.home()["auth"]["firebase"], dict(
                apiKey="key-3", authDomain="other-app.firebaseapp.com", projectId="other-app", appId=None))
            self.assertEqual(self.sign(self.token(aud="triptribe-auth",
                                                  iss="https://securetoken.google.com/triptribe-auth")).status_code, 401)
        with mock.patch.dict(os.environ, dict(NO_FIREBASE_ENV, FIREBASE_PROJECT_ID="other-app")):
            self.assertIsNone(self.home()["auth"]["firebase"])  # no web key for that project
            other = dict(aud="other-app", iss="https://securetoken.google.com/other-app")
            self.assertEqual(self.sign(self.token(**other)).status_code, 200)  # verifying needs only the project

    def test_the_emulator_keeps_its_own_demo_project(self):
        committed = dict(aud="triptribe-auth", iss="https://securetoken.google.com/triptribe-auth")
        with mock.patch.dict(os.environ, dict(NO_FIREBASE_ENV, FIREBASE_AUTH_EMULATOR_HOST="127.0.0.1:9099")):
            auth = self.home()["auth"]
            self.assertEqual((auth["firebase"]["projectId"], auth["firebase"]["authDomain"], auth["emulator"]),
                             ("demo-triptribe", "demo-triptribe.firebaseapp.com", "http://127.0.0.1:9099"))
            self.assertNotIn(json.loads(accounts.WEB_CONFIG.read_text(encoding="utf-8"))["apiKey"], str(auth))
            self.assertEqual(self.sign(jwt.encode(self.claims(**committed), None, algorithm="none")).status_code, 401)
            self.assertEqual(self.sign(self.token(**committed)).status_code, 401)
            self.assertEqual(self.sign(jwt.encode(self.claims(), None, algorithm="none")).status_code, 200)

    def test_certificates_that_cannot_be_fetched_mean_try_again(self):
        def offline():
            raise OSError("offline")
        with mock.patch.object(accounts, "fetch_certs", offline):
            self.assertEqual(self.sign(self.token()).status_code, 503)

    def test_unsigned_emulator_tokens_only_with_the_emulator_and_never_in_production(self):
        unsigned = jwt.encode(self.claims(sub="emu-1"), None, algorithm="none")
        self.assertEqual(self.sign(unsigned).status_code, 401)
        with mock.patch.dict(os.environ, {"FIREBASE_AUTH_EMULATOR_HOST": "127.0.0.1:9199"}):
            self.assertEqual(self.home()["auth"]["emulator"], "http://127.0.0.1:9199")
            self.assertEqual(self.sign(jwt.encode(self.claims(aud="x"), None, algorithm="none")).status_code, 401)
            self.assertEqual(self.sign(unsigned).status_code, 200)
            for prod in ({"VERCEL": "1"}, {"TT_ENV": "production"}):
                with mock.patch.dict(os.environ, prod):
                    self.assertIsNone(self.home(self.b)["auth"]["emulator"])
                    self.assertEqual(self.sign(unsigned, self.b).status_code, 401)

    def test_home_describes_how_to_sign_in(self):
        with mock.patch.dict(os.environ, {"FIREBASE_AUTH_DOMAIN": "tt.firebaseapp.com", "FIREBASE_APP_ID": "1:2:web:3"}):
            self.assertEqual(self.home()["auth"], dict(
                firebase=dict(apiKey="demo-key", authDomain="tt.firebaseapp.com", projectId=PROJECT, appId="1:2:web:3"),
                emulator=None, providers=["google", "email"], phone=False, dev=True))
        self.assertEqual(self.home()["auth"]["firebase"]["authDomain"], PROJECT + ".firebaseapp.com")
        self.assertEqual(self.home()["unread"], 0)


class UsernameTests(Base):
    def check(self, u, c=None):
        return (c or self.a).get("/api/username", params={"u": u}).json()

    def test_the_rules(self):
        for good in ("abc", "a.b_c", "x" * 20, "trav3ller", "_under_", "AaNyA"):
            self.assertTrue(self.check(good)["available"], good)
        for bad, reason in (("ab", "3 to 20"), ("x" * 21, "3 to 20"), ("has space", "letters"), ("émile", "letters"),
                            ("dash-ed", "letters"), (".dot", "start or end"), ("dot.", "start or end"),
                            ("admin", "reserved"), ("_admin_", "reserved"), ("triptribe", "reserved"),
                            ("fuck_you", "different")):
            out = self.check(bad)
            self.assertFalse(out["available"], bad)
            self.assertIn(reason, out["reason"], bad)
        self.assertEqual(self.check("@Aanya ")["username"], "aanya")

    def test_unique_ignoring_case_with_suggestions(self):
        signin(self.a, "aanya")
        out = self.check("AANYA", self.b)
        self.assertEqual((out["available"], out["reason"]), (False, "That username is taken."))
        self.assertTrue(out["suggestions"])
        for s in out["suggestions"]:
            self.assertTrue(self.check(s, self.b)["available"], s)
        self.assertTrue(self.check("aanya")["available"])  # your own

    def test_only_accounts_choose_a_username(self):
        self.assertEqual(self.a.post("/api/profile", json=dict(username="guesty")).status_code, 403)
        signin(self.a, "aanya")
        signin(self.b, "bea")
        r = self.a.post("/api/profile", json=dict(username="Aanya.Travels"))
        self.assertEqual(r.status_code, 200, r.text)
        self.assertEqual(r.json()["account"]["username"], "aanya.travels")
        self.assertEqual(self.b.post("/api/profile", json=dict(username="AANYA.TRAVELS")).status_code, 409)
        self.assertEqual(self.b.post("/api/profile", json=dict(username="no way")).status_code, 400)
        self.assertTrue(self.check("aanya", self.b)["available"])  # the old name is free again


class ProfileFieldTests(Base):
    def test_bio_languages_cover_and_privacy(self):
        signin(self.a, "aanya")
        r = self.a.post("/api/profile", json=dict(bio="  Chai, ghats and slow trains.  ", languages=["Hindi", "हिन्दी", "Hindi"],
                                                   cover="Udaipur", privacy=dict(discoverable="tribe")))
        self.assertEqual(r.status_code, 200, r.text)
        acc = self.home()["account"]
        self.assertEqual((acc["bio"], acc["languages"], acc["cover"]), ("Chai, ghats and slow trains.", ["Hindi", "हिन्दी"], "Udaipur"))
        self.assertEqual(acc["privacy"], dict(discoverable="tribe", add_to_trips="everyone"))
        self.a.post("/api/profile", json=dict(privacy=dict(add_to_trips="nobody"), cover=None, bio=""))
        acc = self.home()["account"]
        self.assertEqual((acc["privacy"], acc["cover"], acc["bio"]), (dict(discoverable="tribe", add_to_trips="nobody"), None, ""))

    def test_invalid_fields_change_nothing(self):
        signin(self.a, "aanya")
        self.a.post("/api/profile", json=dict(bio="Hello", name="Aanya"))
        for body in (dict(bio="x" * 161), dict(bio=7), dict(bio="see www.spam.com"), dict(bio="you bitch"),
                     dict(languages="Hindi"), dict(languages=["x"] * 9), dict(languages=["<b>"]), dict(languages=["Hindi1"]),
                     dict(languages=[7]), dict(cover="Atlantis"), dict(cover="Shillong"), dict(privacy="tribe"),
                     dict(privacy={}), dict(privacy=dict(discoverable="friends")), dict(privacy=dict(colour="red")),
                     dict(name="Chutiya"), dict(name="Visit spam.com"), dict(bio="Fine", name="")):
            self.assertEqual(self.a.post("/api/profile", json=body).status_code, 400, body)
        h = self.home()
        self.assertEqual((h["name"], h["account"]["bio"]), ("Aanya", "Hello"))

    def test_cover_cities_match_the_photo_set(self):
        photos = Path(module.ROOT) / "web" / "public" / "photos"
        names = {p.stem for p in photos.glob("*.webp") if not p.stem.endswith("-800")}
        self.assertEqual({c.lower() for c in accounts.COVER_CITIES}, names)


class ImageTests(Base):
    def setUp(self):
        super().setUp()
        signin(self.a, "aanya")

    def upload(self, path, data, c=None, kind="image/webp"):
        return (c or self.a).post("/api/" + path, content=data, headers={"content-type": kind})

    def fetch(self, url):
        r = self.a.get(url)
        self.assertEqual(r.status_code, 200, url)
        return r

    def test_avatar_is_a_clean_256px_square(self):
        r = self.upload("avatar", photo((400, 300), camera="SpyCam 3000", orientation=6), kind="image/jpeg")
        self.assertEqual(r.status_code, 200, r.text)
        url = r.json()["avatar"]
        self.assertTrue(url.startswith("/media/a/") and url.endswith(".webp"))
        self.assertEqual(self.home()["account"]["avatar"], url)
        served = self.fetch(url)
        self.assertEqual(served.headers["content-type"], "image/webp")
        self.assertIn("immutable", served.headers["cache-control"])
        self.assertNotIn(b"SpyCam", served.content)
        im = Image.open(io.BytesIO(served.content))
        self.assertEqual((im.format, im.size), ("WEBP", (256, 256)))
        self.assertEqual(dict(im.getexif()), {})
        self.assertFalse({"exif", "xmp", "icc_profile"} & set(im.info))
        # Replacing it deletes the old file; removing clears it.
        r = self.upload("avatar", photo(fmt="PNG"))
        self.assertEqual(self.a.get(url).status_code, 404)
        second = r.json()["avatar"]
        r = self.a.post("/api/avatar", json={"remove": True})
        self.assertEqual(r.json(), {"avatar": None})
        self.assertIsNone(self.home()["account"]["avatar"])
        self.assertEqual(self.a.get(second).status_code, 404)

    def test_post_photos_come_in_two_sizes_upright_and_without_metadata(self):
        r = self.upload("media", photo((2400, 1200), orientation=6, camera="SpyCam"), kind="image/jpeg")
        self.assertEqual(r.status_code, 200, r.text)
        item = r.json()
        self.assertEqual((item["w"], item["h"]), (800, 1600))  # turned upright, then fitted in 1600 px
        big = Image.open(io.BytesIO(self.fetch(item["url"]).content))
        small = Image.open(io.BytesIO(self.fetch(item["thumb"]).content))
        self.assertEqual((big.size, small.size), ((800, 1600), (320, 640)))
        for im in (big, small):
            self.assertEqual(dict(im.getexif()), {})
        r = self.upload("media", photo((300, 200)))
        self.assertEqual((r.json()["w"], r.json()["h"]), (300, 200))  # never enlarged

    def test_uploads_need_an_account_and_a_real_image_under_4mb(self):
        guest = client()
        self.assertEqual(self.upload("avatar", photo(), guest).status_code, 401)
        self.assertEqual(self.upload("media", photo(), guest).status_code, 401)
        self.assertEqual(guest.post("/api/avatar", json={"remove": True}).status_code, 401)
        self.assertEqual(self.upload("media", b"\0" * (4 * 1024 * 1024 + 1)).status_code, 413)
        self.assertEqual(self.upload("avatar", b"not an image").status_code, 400)
        self.assertEqual(self.upload("avatar", b"").status_code, 400)
        self.assertEqual(self.upload("media", png_header(20000, 20000)).status_code, 400)
        self.assertEqual(self.upload("media", png_header(8000, 6000)).status_code, 400)
        gif = io.BytesIO()
        Image.new("RGB", (10, 10)).save(gif, "GIF")
        self.assertEqual(self.upload("media", gif.getvalue()).status_code, 400)
        self.assertEqual(self.a.post("/api/avatar", json={"remove": "yes"}).status_code, 400)

    def test_transparent_images_land_on_white(self):
        im = Image.new("RGBA", (50, 50), (0, 0, 0, 0))
        out = io.BytesIO()
        im.save(out, "PNG")
        item = self.upload("media", out.getvalue()).json()
        pixel = Image.open(io.BytesIO(self.fetch(item["url"]).content)).convert("RGB").getpixel((25, 25))
        self.assertGreater(min(pixel), 240)

    def test_media_paths_are_checked(self):
        for path in ("/media/../backend/app.py", "/media/a/short.webp", "/media/x/abcdefghijkl.webp",
                     "/media/a/abcdefghijkl.png", "/media/a/missingmissing.webp"):
            self.assertEqual(self.a.get(path).status_code, 404, path)

    def test_uploads_are_rate_limited(self):
        with mock.patch.dict(LIMITS, {"media": (2, 3600)}):
            for expected in (200, 200, 429):
                self.assertEqual(self.upload("media", photo()).status_code, expected)

    def test_vercel_blob_when_a_token_is_set(self):
        calls = []

        def fake(request, timeout):
            calls.append(request)
            if request.full_url.endswith("/delete"):
                return b"{}"
            path = request.full_url.split("pathname=")[1]
            return json.dumps({"url": "https://store.public.blob.vercel-storage.com/" + path}).encode()
        with mock.patch.dict(os.environ, {"BLOB_READ_WRITE_TOKEN": "vercel_blob_rw_STORE123_secret"}), \
                mock.patch.object(media, "http", fake):
            first = self.upload("avatar", photo()).json()["avatar"]
            self.assertTrue(first.startswith("https://store.public.blob.vercel-storage.com/a/"))
            put = calls[0]
            self.assertEqual(put.get_method(), "PUT")
            self.assertTrue(put.full_url.startswith("https://vercel.com/api/blob/?pathname=a/"))
            headers = {k.lower(): v for k, v in put.header_items()}
            self.assertEqual(headers["authorization"], "Bearer vercel_blob_rw_STORE123_secret")
            self.assertEqual((headers["x-vercel-blob-access"], headers["x-content-type"], headers["x-add-random-suffix"]),
                             ("public", "image/webp", "0"))
            self.assertEqual(headers["x-vercel-blob-store-id"], "STORE123")
            Image.open(io.BytesIO(put.data)).verify()
            self.upload("avatar", photo())
            delete = calls[2]
            self.assertTrue(delete.full_url.endswith("/delete"))
            self.assertEqual(json.loads(delete.data), {"urls": [first]})
            item = self.upload("media", photo()).json()
            self.assertTrue(item["thumb"].endswith("-640.webp"))
        self.assertFalse(list(media.ROOT.rglob("*.webp")) if media.ROOT.exists() else [])


class ModerationTests(unittest.TestCase):
    def test_screen(self):
        for text in ("A walk to the ghats", "Hampi at sunrise", "Scunthorpe", "class of 2026", "Kutti's dosa", ""):
            self.assertEqual(moderate.screen(text), "ok", text)
        for text in ("fuck this", "F U C K", "fuuuuck", "you b1tch", "MADARCHOD", "chutiya hai"):
            self.assertEqual(moderate.screen(text), "block", text)
        for text in ("see https://x.io", "www.example.com", "visit cheap-tours.in now"):
            self.assertEqual(moderate.screen(text), "hold", text)


@unittest.skipIf(PG_URL, "the legacy file format is SQLite")
class LegacyMigrationTests(unittest.TestCase):
    OLD_SCHEMA = """
    CREATE TABLE profiles(id TEXT PRIMARY KEY, name TEXT, dna TEXT);
    CREATE TABLE trips(id TEXT PRIMARY KEY, owner TEXT, invite TEXT UNIQUE, body TEXT);
    CREATE TABLE access(trip TEXT, user TEXT, PRIMARY KEY(trip,user));
    CREATE TABLE posts(id TEXT PRIMARY KEY, owner TEXT, body TEXT);
    CREATE TABLE stories(id TEXT PRIMARY KEY, trip TEXT UNIQUE, body TEXT);
    CREATE TABLE blocks(user TEXT, target TEXT, PRIMARY KEY(user,target));
    CREATE TABLE prefs(user TEXT PRIMARY KEY, body TEXT);
    """

    def test_a_first_release_database_upgrades_in_place(self):
        isolate(self)
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        path = Path(tmp.name) / "trips.sqlite3"
        # Build trips with today's code in a scratch database, then write them in the old layout.
        a = client()
        t1, t2 = new_trip(a, "Kochi"), new_trip(a, "Jaipur")
        t2 = act(a, t2, "share")
        with store.db() as c:
            bodies = {r["id"]: json.dumps({k: v for k, v in json.loads(r["body"]).items() if k not in ("claims", "upi")})
                      for r in c.execute("select id, body from trips")}
            story_body = c.execute("select body from stories").fetchone()["body"]
        old = sqlite3.connect(path)
        old.executescript(self.OLD_SCHEMA)
        old.executemany("insert into profiles values(?,?,?)", [("me", "Asha", '{"pace": "Packed"}'), ("other", "Ravi", "{}")])
        for tid in (t1["id"], t2["id"]):
            old.execute("insert into trips values(?,?,?,?)", (tid, "me", "inv-" + tid, bodies[tid]))
            old.execute("insert into access values(?,?)", (tid, "me"))
        old.execute("insert into stories values(?,?,?)", ("story-1", t2["id"], story_body))
        post = dict(city="Kochi", kind="Hidden gem", title="Quiet ghat", text="Go early", date="2026-12-01", capacity=1,
                    host="Ravi", review="visible", requests={})
        old.execute("insert into posts values(?,?,?)", ("p1", "other", json.dumps(post)))
        old.execute("insert into posts values(?,?,?)", ("p2", "other", json.dumps(dict(post, title="Newer"))))
        old.execute("insert into prefs values(?,?)", ("me", json.dumps(dict(home="Pune"))))
        old.execute("insert into blocks values(?,?)", ("me", "blocked-person"))
        old.commit()
        old.close()

        store.use(path)
        store.migrate()
        store.migrate()  # idempotent
        me = client()
        me.cookies.set("tt_session", "me", domain="testserver.local")  # today's cookie: the profile id
        h = me.get("/api/home").json()
        self.assertEqual((h["name"], h["home"], h["dna"]), ("Asha", "Pune", {"pace": "Packed"}))
        self.assertEqual([t["id"] for t in h["trips"]], [t2["id"], t1["id"]])  # newest first, as before
        self.assertEqual(h["trips"][0]["story"], "story-1")
        self.assertEqual(me.get("/api/trips/" + t1["id"]).json()["me"], "Ali")
        self.assertEqual([p["title"] for p in me.get("/api/community/Kochi").json()], ["Newer", "Quiet ghat"])
        self.assertEqual(me.get("/api/stories/story-1").json()["author"]["name"], "Asha")
        con = sqlite3.connect(path)
        cols = {t: [r[1] for r in con.execute(f"pragma table_info({t})")] for t in ("access", "blocks", "prefs")}
        con.close()
        for t, names in cols.items():
            self.assertIn("user_id", names, t)
            self.assertNotIn("user", names, t)
        # And it keeps working for writes.
        trip = me.get("/api/trips/" + t1["id"]).json()
        act(me, trip, "note", text="Still here")
        self.assertEqual(me.get("/api/home").json()["trips"][1]["notes"], 1)


if __name__ == "__main__":
    unittest.main()
