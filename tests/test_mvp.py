"""Offline MVP regression tests. Each test uses an isolated SQLite database."""
import unittest
import tempfile
from pathlib import Path
from fastapi.testclient import TestClient
from backend import app as module
from backend.catalog import CITIES, PLACES
from backend.engine import leg, origin

class TripTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        original=module.DATA
        # Copy schema only, so tests never read or change travellers' trips.
        with module.db() as c:
            schema=c.execute("select sql from sqlite_master where type='table'").fetchall()
        module.DATA=Path(self.tmp.name)
        self.addCleanup(setattr,module,"DATA",original)
        with module.db() as c:
            for row in schema: c.execute(row[0])
        self.a=TestClient(module.app)
        self.b=TestClient(module.app)
    def trip(self,city="Kochi"):
        r=self.a.post("/api/trips",json=dict(city=city,date="2026-12-09",members=["Ali","Bea","Chen"],interests=["Food","Craft"]))
        self.assertEqual(r.status_code,200,r.text)
        return self.a.get("/api/trips/"+r.json()["id"]).json()
    def action(self,t,op,**kwargs):
        return self.a.post("/api/trips/"+t["id"]+"/action",json=dict(version=t["version"],op=op,**kwargs))
    def test_every_destination_has_local_feasible_routes(self):
        for city in CITIES:
            t=self.trip(city)
            self.assertTrue(all(t["days"]),city)
            for day in t["days"]:
                previous=t["start"]
                for stop in day:
                    p=PLACES[stop["id"]]
                    self.assertEqual(p["city"],city)
                    self.assertGreaterEqual(stop["arrival"],max(previous+stop["leg"]["minutes"],p["opens"]))
                    self.assertLessEqual(stop["end"],p["closes"])
                    previous=stop["end"]
                self.assertLessEqual(previous+leg((p["lat"],p["lon"]),origin(t),t["mode"])["minutes"],t["end"])
            self.assertTrue(t["transport"][0]["Walk"]["minutes"]>=0)
    def test_privacy_sharing_and_expenses(self):
        t=self.trip()
        path="/api/trips/"+t["id"]
        self.assertEqual(self.b.get(path).status_code,404)
        self.assertEqual(self.b.post("/api/join/"+t["invite"]).status_code,200)
        self.assertFalse(self.b.get(path).json()["owner"])
        expense=dict(paise=101,payer="Ali",participants=["Ali","Chen"],name="Lunch")
        result=self.action(t,"expense",**expense)
        self.assertEqual(result.status_code,200,result.text)
        self.assertEqual(self.action(t,"expense",**expense).status_code,409)
        t=result.json()
        self.assertEqual(sum(t["balances"].values()),0)
        self.assertEqual(t["balances"]["Bea"],0)
        t=self.action(t,"share").json()
        story=self.b.get("/api/stories/"+t["story"]).json()
        self.assertNotIn("expenses",story)
        self.action(t,"revoke")
        self.assertEqual(self.b.get("/api/stories/"+t["story"]).status_code,404)
    def test_proposal_undo_preferences_and_options(self):
        t=self.trip("Delhi")
        orig=t["days"][0]
        t=self.action(t,"pin",place=orig[1]["id"]).json()
        before=t["days"][0]
        preview=self.action(t,"preview",reason="Rain",delay=0)
        self.assertEqual(preview.status_code,200,preview.text)
        t=self.action(t,"apply",reason="Rain",delay=0).json()
        pinned=next(s for s in t["days"][0] if s["pinned"])
        self.assertEqual(pinned["arrival"],orig[1]["arrival"])
        t=self.action(t,"undo").json()
        self.assertEqual(t["days"][0],before)
        self.assertEqual(self.a.get("/api/trips/"+t["id"]+"/options?window=1").json(),[])
        t=self.action(t,"preference",member="Bea",interest="Nature").json()
        self.assertEqual(t["preferences"]["Bea"],["Nature"])
        t=self.action(t,"learn",feedback="Too rushed").json()
        self.assertEqual(self.a.get("/api/home").json()["dna"]["pace"],"Relaxed")
        self.assertEqual(self.a.post("/api/assistant",json={"text":"make it less tiring"}).json()["intent"],"Lighter day")
    def test_social_capacity_and_private_safety_reports(self):
        p=dict(city="Panaji",title="Riverside walk",text="Meet at the promenade",date="2026-12-09",capacity=1)
        self.a.post("/api/community",json=dict(p,kind="Safety report"))
        self.assertFalse(self.b.get("/api/community/Panaji").json())
        self.a.post("/api/community",json=dict(p,kind="Join a day"))
        post=self.b.get("/api/community/Panaji").json()[0]
        path="/api/community/"+post["id"]
        self.b.post(path,json={"op":"request"})
        host=self.a.get("/api/community/Panaji").json()[0]
        self.a.post(path,json=dict(op="Accept",key=host["applicants"][0]["key"]))
        self.assertEqual(self.b.get("/api/community/Panaji").json()[0]["status"],"Accepted")
    def test_radar_adds_a_feasible_detour_and_undo_restores_day(self):
        t=self.trip("Jaipur")
        before=t["days"][0]
        fits=self.a.get("/api/trips/"+t["id"]+"/radar?day=0").json()
        self.assertTrue(fits)
        key=min(fits,key=fits.get)
        after=self.action(t,"add",place=key).json()
        self.assertIn(key,[s["id"] for s in after["days"][0]])
        self.assertEqual(self.action(after,"undo").json()["days"][0],before)
if __name__=="__main__": unittest.main()
