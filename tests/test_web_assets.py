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

    def test_index_links_layered_legacy_css_then_new_css(self):
        html = self.client.get("/").text
        self.assertIn('href="/legacy.css"', html)
        self.assertIn('href="/tt.css"', html)
        self.assertLess(html.index('href="/legacy.css"'), html.index('href="/tt.css"'))
        self.assertNotIn('href="/style.css"', html)

    def test_legacy_css_wraps_old_styles_in_a_layer(self):
        css = self.client.get("/legacy.css").text
        for name in ("style.css", "travel.css", "discover.css"):
            self.assertIn(f'@import url("/{name}") layer(legacy);', css)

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

    def test_bundle_stays_within_the_phone_budget(self):
        # Before the overhaul: 66,124 bytes gzipped. Motion with LazyMotion + domMax,
        # AnimatePresence and drag measures ~59 KB on its own, so ~136 KB is the floor
        # with the kit. Resolving Motion's CommonJS build instead gave ~169 KB.
        import gzip
        app = (ROOT / "web" / "public" / "app.js").read_bytes()
        self.assertLess(len(gzip.compress(app)), 140_000)


if __name__ == "__main__":
    unittest.main()
