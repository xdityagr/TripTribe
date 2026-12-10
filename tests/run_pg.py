"""Run the whole Python suite on a throwaway Postgres server.

    python tests/run_pg.py            (npm run test:pg)

Where the server comes from, in order:
- TT_TEST_DATABASE_URL, an empty database you provide (everything in its public schema is dropped);
- the pgserver package (pip install pgserver; it has wheels for Python 3.9 to 3.12);
- Postgres binaries in TT_PG_BIN (a folder with initdb and pg_ctl), such as pgserver/pginstall/bin
  unpacked from the pgserver wheel, which works with any Python.
"""
import os
import shutil
import socket
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def run(url):
    env = dict(os.environ, TT_TEST_DATABASE_URL=url)
    return subprocess.call([sys.executable, "-m", "unittest", "discover", "-s", "tests", *sys.argv[1:]], cwd=ROOT, env=env)


def main():
    if os.getenv("TT_TEST_DATABASE_URL"):
        return run(os.environ["TT_TEST_DATABASE_URL"])
    home = Path(tempfile.mkdtemp(prefix="tt-pg-"))
    try:
        try:
            import pgserver
        except ImportError:
            pgserver = None
        if pgserver:
            server = pgserver.get_server(home / "data", cleanup_mode="stop")
            return run(server.get_uri())
        bin_dir = os.getenv("TT_PG_BIN")
        if not bin_dir or not (Path(bin_dir) / ("initdb.exe" if os.name == "nt" else "initdb")).exists():
            sys.exit("No Postgres: pip install pgserver (Python 3.12 or older), or set TT_PG_BIN or TT_TEST_DATABASE_URL.")
        tool = lambda name: str(Path(bin_dir) / name)  # noqa: E731
        data, port = home / "data", free_port()
        subprocess.run([tool("initdb"), "-D", str(data), "-U", "postgres", "-A", "trust", "-E", "UTF8", "--no-locale"],
                       check=True, stdout=subprocess.DEVNULL)
        subprocess.run([tool("pg_ctl"), "-D", str(data), "-l", str(home / "log.txt"), "-w", "-o",
                        f"-p {port} -h 127.0.0.1", "start"], check=True, stdout=subprocess.DEVNULL)
        try:
            return run(f"postgresql://postgres@127.0.0.1:{port}/postgres")
        finally:
            subprocess.run([tool("pg_ctl"), "-D", str(data), "-m", "fast", "-w", "stop"], stdout=subprocess.DEVNULL)
    finally:
        shutil.rmtree(home, ignore_errors=True)


if __name__ == "__main__":
    sys.exit(main())
