"""Static web assets: fonts, stylesheets and the install manifest."""
import unittest
import tempfile
from pathlib import Path
from fastapi.testclient import TestClient
from backend import app as module

ROOT = Path(__file__).resolve().parents[1]


class WebAssetTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        original = module.DATA
        with module.db() as c:
            schema = c.execute("select sql from sqlite_master where type='table'").fetchall()
        module.DATA = Path(self.tmp.name)
        self.addCleanup(setattr, module, "DATA", original)
        with module.db() as c:
            for row in schema:
                c.execute(row[0])
        self.client = TestClient(module.app)

    def test_fonts_are_served_as_woff2(self):
        r = self.client.get("/fonts/plus-jakarta-sans-latin-wght-normal.woff2")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers["content-type"], "font/woff2")
        r = self.client.get("/fonts/instrument-serif-latin-400-italic.woff2")
        self.assertEqual(r.status_code, 200)

    def test_index_links_only_the_new_stylesheet(self):
        html = self.client.get("/").text
        self.assertIn('href="/tt.css"', html)
        for old in ("legacy.css", "style.css", "travel.css", "discover.css"):
            self.assertNotIn(old, html)
            self.assertEqual(self.client.get("/" + old).status_code, 404, old)

    def test_city_photos_are_served_with_credits(self):
        for path in ("/photos/udaipur.webp", "/photos/udaipur-800.webp", "/photos/CREDITS.md"):
            self.assertEqual(self.client.get(path).status_code, 200, path)
        self.assertEqual(self.client.get("/photos/udaipur.webp").headers["content-type"], "image/webp")

    def test_manifest_makes_the_app_installable(self):
        r = self.client.get("/manifest.webmanifest")
        self.assertEqual(r.status_code, 200)
        self.assertEqual(r.headers["content-type"], "application/manifest+json")
        m = r.json()
        self.assertEqual((m["name"], m["short_name"], m["display"], m["start_url"]), ("TripTribe", "TripTribe", "standalone", "/"))
        self.assertEqual({i["sizes"] for i in m["icons"]}, {"192x192", "512x512"})
        for i in m["icons"]:
            self.assertEqual(self.client.get(i["src"]).status_code, 200)

    def test_index_supports_safe_areas_and_install(self):
        html = self.client.get("/").text
        for needle in ('viewport-fit=cover', 'rel="manifest"', 'rel="apple-touch-icon"', 'name="theme-color" content="#ffffff"'):
            self.assertIn(needle, html)

    def test_static_files_are_revalidated_so_updates_show_without_a_hard_reload(self):
        for path in ("/", "/app.js", "/tt.css", "/tt/tokens.css"):
            r = self.client.get(path)
            self.assertEqual(r.status_code, 200, path)
            self.assertIn("no-cache", r.headers.get("cache-control", ""), path)

    def first_load(self):
        """app.js plus every chunk it imports statically, followed through chunk to chunk."""
        import re
        public = ROOT / "web" / "public"
        pattern = re.compile(rb'(?:import|from)\s*["\'](\./(?:chunks/)?[^"\']+\.js)["\']')
        seen, queue = {}, [public / "app.js"]
        while queue:
            path = queue.pop().resolve()
            if path in seen:
                continue
            seen[path] = path.read_bytes()
            for ref in pattern.findall(seen[path]):
                queue.append(path.parent / ref.decode())
        return seen

    def test_first_load_stays_within_the_phone_budget(self):
        # Before the overhaul: 66,124 bytes gzipped. Motion with LazyMotion + domMax,
        # AnimatePresence and drag measures ~59 KB on its own. Screens other than Home
        # are separate chunks that load when the browser is idle, so only the shell and
        # Home count here.
        import gzip
        files = self.first_load()
        self.assertGreater(len(files), 1)  # the split build, not one bundle
        self.assertLess(sum(len(gzip.compress(b)) for b in files.values()), 140_000)

    def test_lazy_screens_are_not_in_the_first_load(self):
        names = {p.name for p in self.first_load()}
        for screen in ("PlanFlow", "TripScreen", "Trips", "Place", "MapScreen"):
            self.assertFalse(any(n.startswith(screen + "-") for n in names), screen)
        index = (ROOT / "web" / "public" / "index.html").read_text(encoding="utf-8")
        self.assertIn('<script type="module" src="/app.js"></script>', index)


if __name__ == "__main__":
    unittest.main()
