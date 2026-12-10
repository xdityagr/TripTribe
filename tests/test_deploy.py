"""Deploying: the Vercel config and entry point, what the app refuses to do on Vercel, and the emulator setup."""
import importlib.util
import io
import json
import os
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock
from tt_support import isolate
from fastapi.testclient import TestClient
from PIL import Image
from backend import app as module, accounts, media, store

ROOT = Path(__file__).resolve().parents[1]


def read(name):
    return json.loads((ROOT / name).read_text(encoding="utf-8"))


def python(code, **env):
    """Run code in a fresh interpreter with a clean deployment environment."""
    clean = {k: v for k, v in os.environ.items()
             if k not in ("DATABASE_URL", "TRIPTRIBE_DATA", "VERCEL", "BLOB_READ_WRITE_TOKEN")}
    return subprocess.run([sys.executable, "-c", code], cwd=ROOT, env=dict(clean, **env), capture_output=True, text=True,
                          timeout=120)


class VercelConfigTests(unittest.TestCase):
    def test_vercel_json(self):
        config = read("vercel.json")
        self.assertEqual((config["framework"], config["outputDirectory"]), (None, "web/public"))
        self.assertEqual(config["buildCommand"], "npm run " + "build")
        self.assertIn("build", read("package.json")["scripts"])
        [(entry, settings)] = config["functions"].items()
        self.assertTrue((ROOT / entry).is_file())
        self.assertEqual(settings["includeFiles"], "backend/**")
        for excluded in ("node_modules/**", "web/**", "tests/**"):
            self.assertIn(excluded, settings["excludeFiles"])
        self.assertEqual({r["source"]: r["destination"] for r in config["rewrites"]},
                         {"/api/:path*": "/api/index", "/media/:path*": "/api/index"})
        self.assertNotIn("env", config)  # secrets live in the project's settings, never in the repo
        # The API runs in Singapore, next to the Neon database, rather than Vercel's default in the US.
        self.assertEqual(config["regions"], ["sin1"])

    def test_the_entry_point_serves_the_app(self):
        spec = importlib.util.spec_from_file_location("vercel_entry", ROOT / "api" / "index.py")
        entry = importlib.util.module_from_spec(spec)
        spec.loader.exec_module(entry)
        self.assertIs(entry.app, module.app)

    def test_requirements_cover_the_imports(self):
        names = {line.split("==")[0].split(">=")[0].split("[")[0].strip().lower()
                 for line in (ROOT / "requirements.txt").read_text().splitlines() if line.strip()}
        self.assertTrue({"fastapi", "pillow", "pyjwt", "psycopg"} <= names, names)


class OnVercelTests(unittest.TestCase):
    def test_vercel_needs_a_database_url(self):
        r = python("import backend.app", VERCEL="1")
        self.assertNotEqual(r.returncode, 0)
        self.assertIn("Set DATABASE_URL", r.stderr)
        with tempfile.TemporaryDirectory() as tmp:
            with mock.patch.dict(os.environ, {"VERCEL": "1", "DATABASE_URL": "postgresql://u@db.example/tt"}):
                self.assertEqual(store.configured(tmp), "postgresql://u@db.example/tt")
            with mock.patch.dict(os.environ, {"VERCEL": "", "DATABASE_URL": ""}):
                self.assertEqual(store.configured(Path(tmp) / "d"), Path(tmp) / "d" / "trips.sqlite3")

    def test_files_only_ever_go_to_tmp(self):
        r = python("from backend.util import DATA; from backend import media; print(DATA.as_posix(), media.ROOT.as_posix())",
                   VERCEL="1")
        self.assertEqual(r.stdout.split(), ["/tmp/triptribe", "/tmp/triptribe/media"], r.stderr)

    def test_photos_need_blob_storage_on_vercel(self):
        isolate(self)
        c = TestClient(module.app)
        c.post("/api/auth/dev", json=dict(name="Asha", username="asha"))
        out = io.BytesIO()
        Image.new("RGB", (64, 64), "red").save(out, "PNG")
        with mock.patch.dict(os.environ, {"VERCEL": "1"}):
            for path in ("/api/avatar", "/api/media"):
                r = c.post(path, content=out.getvalue(), headers={"content-type": "image/png"})
                self.assertEqual(r.status_code, 503, path)
            media.remove_files(["/media/a/xxxxxxxx.webp"])  # deleting is a quiet no-op
        self.assertEqual(list(media.ROOT.rglob("*")), [])


class EmulatorSetupTests(unittest.TestCase):
    def test_the_emulator_files_agree(self):
        project = read(".firebaserc")["projects"]["default"]
        self.assertEqual(project, accounts.EMULATOR_PROJECT)
        self.assertTrue(project.startswith("demo-"))  # a demo project never touches real Firebase
        scripts = read("package.json")["scripts"]
        self.assertIn("--only auth --project " + project, scripts["emulators"])
        self.assertEqual(read("firebase.json")["emulators"]["auth"], {"host": "127.0.0.1", "port": 9099})
        self.assertIn("backend.dev", scripts["start:emulator"])


if __name__ == "__main__":
    unittest.main()
