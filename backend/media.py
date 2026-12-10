"""Photos people upload: profile photos and post photos.

Every image is decoded under a pixel limit, turned upright from its EXIF orientation and
re-encoded as WebP from fresh pixels, so no EXIF, GPS, XMP or ICC data survives. Files go to
DATA/media, served at /media/<key>, or to Vercel Blob when BLOB_READ_WRITE_TOKEN is set.
"""
import base64
import io
import json
import os
import re
import warnings
from urllib.parse import quote
from urllib.request import Request as HttpRequest, urlopen
from fastapi import APIRouter, Request
from fastapi.responses import FileResponse
from PIL import Image, ImageOps
from starlette.concurrency import run_in_threadpool
from .accounts import require_account
from .store import db
from .util import DATA, fail, uid, now_us, on_vercel, throttle

router = APIRouter()
MAX_BYTES = 4 * 1024 * 1024
Image.MAX_IMAGE_PIXELS = 24_000_000  # decompression bombs: refuse anything bigger than a 24 MP camera's ~6000 x 4000
ROOT = DATA / "media"
KEY = re.compile(r"[ap]/[A-Za-z0-9_-]{8,64}\.webp")
TOO_BIG = "Choose a photo under 4 MB."
UNREADABLE = "Choose a JPEG, PNG or WebP photo."
LANCZOS = Image.Resampling.LANCZOS


# Images --------------------------------------------------------------------------------------

def decode(raw, target=1600):
    """Pixels from an upload, upright, on white where it was transparent. A JPEG is decoded at the
    smallest of 1/2, 1/4 or 1/8 scale that still covers `target` px each way, which saves most of the
    memory a full-size phone photo would take."""
    try:
        with warnings.catch_warnings():
            warnings.simplefilter("error", Image.DecompressionBombWarning)
            im = Image.open(io.BytesIO(raw), formats=("JPEG", "PNG", "WEBP"))
            if im.width * im.height > Image.MAX_IMAGE_PIXELS:
                raise ValueError("too many pixels")
            if im.format == "JPEG":
                im.draft("RGB", (target, target))
            im.load()
            im = ImageOps.exif_transpose(im)
        if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
            im = im.convert("RGBA")
            flat = Image.new("RGB", im.size, "white")
            flat.paste(im, mask=im.getchannel("A"))
            return flat
        return im.convert("RGB")
    except Exception:
        fail(UNREADABLE)


def webp(im, quality=82):
    """WebP bytes from fresh pixels: nothing from the original file's metadata is carried over."""
    fresh = Image.new("RGB", im.size)
    fresh.paste(im)
    out = io.BytesIO()
    fresh.save(out, "WEBP", quality=quality, method=4)
    return out.getvalue()


def fit(im, size):
    copy = im.copy()
    copy.thumbnail((size, size), LANCZOS)
    return copy


# Storage -------------------------------------------------------------------------------------

def http(request, timeout):
    """The one network call behind Vercel Blob; tests replace it."""
    with urlopen(request, timeout=timeout) as response:
        return response.read()


class Local:
    def put(self, key, data):
        path = ROOT / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return "/media/" + key

    def delete(self, urls):
        for url in urls:
            key = url[len("/media/"):] if isinstance(url, str) and url.startswith("/media/") else None
            if key and KEY.fullmatch(key):
                (ROOT / key).unlink(missing_ok=True)


class Blob:
    """Vercel Blob over its REST API (what @vercel/blob's put() and del() send)."""
    API = "https://vercel.com/api/blob"

    def __init__(self, token):
        self.token = token
        parts = token.split("_")
        self.store = parts[3] if len(parts) > 3 else ""

    def headers(self):
        h = {"authorization": "Bearer " + self.token, "x-api-version": "13"}
        if self.store:
            h["x-vercel-blob-store-id"] = self.store
        return h

    def put(self, key, data):
        request = HttpRequest(f"{self.API}/?pathname={quote(key)}", data=data, method="PUT", headers=dict(
            self.headers(), **{"x-vercel-blob-access": "public", "x-content-type": "image/webp",
                               "x-add-random-suffix": "0", "x-cache-control-max-age": "31536000"}))
        try:
            return json.loads(http(request, 20))["url"]
        except (OSError, ValueError, KeyError, TypeError):
            fail("The photo couldn't be saved. Please try again.", 502)

    def delete(self, urls):
        urls = [u for u in urls if isinstance(u, str) and u.startswith("https://")]
        if not urls:
            return
        request = HttpRequest(f"{self.API}/delete", data=json.dumps({"urls": urls}).encode(), method="POST",
                              headers=dict(self.headers(), **{"content-type": "application/json"}))
        try:
            http(request, 10)
        except OSError:
            pass  # best effort: a leftover file only costs a little storage


class Unset:
    """On Vercel without Blob: files written to /tmp would vanish with the instance, so refuse them."""
    def put(self, key, data):
        fail("Photo uploads aren't set up on this server yet.", 503)

    def delete(self, urls):
        pass


def storage():
    token = os.getenv("BLOB_READ_WRITE_TOKEN")
    if token:
        return Blob(token)
    return Unset() if on_vercel() else Local()


def remove_files(urls):
    urls = [u for u in urls if u]
    if urls:
        storage().delete(urls)


# Reading uploads -----------------------------------------------------------------------------

async def read_body(request):
    size = request.headers.get("content-length", "")
    if size.isdigit() and int(size) > MAX_BYTES:
        fail(TOO_BIG, 413)
    chunks, total = [], 0
    async for chunk in request.stream():
        total += len(chunk)
        if total > MAX_BYTES:
            fail(TOO_BIG, 413)
        chunks.append(chunk)
    if not total:
        fail("Choose a photo to upload.")
    return b"".join(chunks)


def is_json(request):
    return request.headers.get("content-type", "").split(";")[0].strip() == "application/json"


# Profile photos ------------------------------------------------------------------------------

def save_avatar(user, raw):
    with db() as c:
        require_account(c, user, "add a profile photo")
        throttle(c, user, "media")
    square = ImageOps.fit(decode(raw, target=256), (256, 256), LANCZOS, centering=(0.5, 0.5))
    url = storage().put(f"a/{uid()}.webp", webp(square, 85))
    with db() as c:
        old = c.execute("select avatar from profiles where id=?", (user,)).fetchone()["avatar"]
        c.execute("update profiles set avatar=? where id=?", (url, user))
    remove_files([old])
    return {"avatar": url}


def clear_avatar(user):
    with db() as c:
        row = require_account(c, user, "change your profile photo")
        c.execute("update profiles set avatar=? where id=?", (None, user))
    remove_files([row["avatar"]])
    return {"avatar": None}


@router.post("/api/avatar")
async def avatar(request: Request):
    user = request.state.user
    if is_json(request):
        try:
            body = json.loads(await read_body(request))
        except ValueError:
            body = None
        if not isinstance(body, dict) or body.get("remove") is not True:
            fail("Send a photo, or {remove: true} to remove yours.")
        return await run_in_threadpool(clear_avatar, user)
    raw = await read_body(request)
    return await run_in_threadpool(save_avatar, user, raw)


# Post photos ---------------------------------------------------------------------------------

def ingest(user, raw):
    """Store a post photo at 1600 px and 640 px. Returns the media row's fields (not yet in the database)."""
    im = decode(raw)
    big, small = fit(im, 1600), fit(im, 640)
    key, files = uid(), storage()
    url = files.put(f"p/{key}.webp", webp(big))
    thumb = files.put(f"p/{key}-640.webp", webp(small, 78))
    return dict(id=uid(), url=url, thumb=thumb, w=big.width, h=big.height)


def record(c, user, item, post=None):
    c.execute("insert into media(id, owner, url, thumb, w, h, post, created) values(?,?,?,?,?,?,?,?)",
              (item["id"], user, item["url"], item["thumb"], item["w"], item["h"], post, now_us()))


def save_media(user, raw):
    with db() as c:
        require_account(c, user, "share photos")
        throttle(c, user, "media")
    item = ingest(user, raw)
    with db() as c:
        record(c, user, item)
        # Photos uploaded but never posted are cleared out after a day.
        stale = c.execute("select id, url, thumb from media where owner=? and post is null and created<?",
                          (user, now_us() - 86400 * 1_000_000)).fetchall()
        for row in stale:
            c.execute("delete from media where id=?", (row["id"],))
    remove_files([u for row in stale for u in (row["url"], row["thumb"])])
    return item


@router.post("/api/media")
async def upload(request: Request):
    raw = await read_body(request)
    return await run_in_threadpool(save_media, request.state.user, raw)


def from_data_url(src):
    """The bytes of a journal photo (a data: URL stored in the trip)."""
    try:
        return base64.b64decode(src.split(",", 1)[1], validate=True)
    except (AttributeError, IndexError, ValueError):
        fail(UNREADABLE)


def attach(c, user, refs, post):
    """Attach the uploader's own unposted photos to a post. Returns [{url, thumb, w, h}]."""
    if not isinstance(refs, list) or len(refs) > 6:
        fail("Add up to 6 photos.")
    ids = [ref.get("id") if isinstance(ref, dict) else ref for ref in refs]
    if len(set(map(str, ids))) != len(ids):
        fail("Each photo can be added once.")
    photos = []
    for mid in ids:
        row = c.execute("select * from media where id=? and owner=? and post is null" + c.lock,
                        (mid, user)).fetchone() if isinstance(mid, str) else None
        if not row:
            fail("That photo isn't yours to post, or it's already in a post.", 403)
        c.execute("update media set post=? where id=?", (post, mid))
        photos.append(dict(url=row["url"], thumb=row["thumb"], w=row["w"], h=row["h"]))
    return photos


@router.get("/media/{key:path}")
def media_file(key: str):
    path = ROOT / key
    if not KEY.fullmatch(key) or not path.is_file():
        fail("Not found", 404)
    return FileResponse(path, media_type="image/webp", headers={
        "Cache-Control": "public, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff"})
