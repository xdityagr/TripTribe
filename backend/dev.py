"""Run the server against the Firebase Auth emulator, with its own data folder.

    npm run emulators          (one terminal: the Auth emulator on 127.0.0.1:9099)
    npm run start:emulator     (another: this server on 127.0.0.1:8765)

Options: --port N, --data FOLDER (default data/emulator), --emulator HOST:PORT.
Accounts made in the emulator are fake, so they live apart from the data/ you sign in to for real.
"""
import argparse
import os
from pathlib import Path


def main():
    root = Path(__file__).resolve().parents[1]
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--data", default=str(root / "data" / "emulator"))
    parser.add_argument("--emulator", default=os.getenv("FIREBASE_AUTH_EMULATOR_HOST") or "127.0.0.1:9099")
    args = parser.parse_args()
    os.environ["FIREBASE_AUTH_EMULATOR_HOST"] = args.emulator
    os.environ["TRIPTRIBE_DATA"] = args.data
    os.environ.pop("DATABASE_URL", None)
    import uvicorn
    print(f"TripTribe on http://127.0.0.1:{args.port} with the Auth emulator at {args.emulator}; data in {args.data}")
    uvicorn.run("backend.app:app", host="127.0.0.1", port=args.port)


if __name__ == "__main__":
    main()
