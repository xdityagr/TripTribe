"""Browser checks for the TripTribe UI.

Usage:
    python tools/ui_check.py <check> [<check> ...]
    python tools/ui_check.py all

Starts its own server on port 8766 with a throwaway data folder, so it never
touches real trips. Screenshots go to tools/shots/. Exits non-zero if any check fails.
"""
import os
import subprocess
import sys
import tempfile
import time
import urllib.request
from pathlib import Path

from PIL import Image, ImageChops
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "tools" / "shots"
PORT = int(os.environ.get("TT_PORT", "8766"))
BASE = f"http://127.0.0.1:{PORT}"
PHONE = {"width": 390, "height": 844}
DESKTOP = {"width": 1280, "height": 900}


class CheckFailed(AssertionError):
    pass


def expect(cond, message):
    if not cond:
        raise CheckFailed(message)


def start_server(data_dir):
    env = dict(os.environ, TRIPTRIBE_DATA=data_dir)
    # Google stays off: the checks run the free map and never spend the owner's quota. Empty
    # values also stop the server reading the keys from .env.
    for name in ("GOOGLE_PLACES_KEY", "GOOGLE_MAPS_BROWSER_KEY", "GOOGLE_MAPS_API_KEY", "GOOGLE_MAPS_MAP_ID"):
        env[name] = ""
    proc = subprocess.Popen(
        [sys.executable, "-m", "uvicorn", "backend.app:app", "--host", "127.0.0.1", "--port", str(PORT)],
        cwd=ROOT, env=env, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL,
    )
    for _ in range(100):
        try:
            with urllib.request.urlopen(BASE + "/api/home", timeout=1) as r:
                if r.status == 200:
                    return proc
        except OSError:
            time.sleep(0.1)
    proc.kill()
    raise RuntimeError("UI check server did not start on port %d" % PORT)


def open_page(browser, viewport=PHONE, init_script=None, media=None):
    ctx = browser.new_context(viewport=viewport, device_scale_factor=2, color_scheme="light")
    if init_script:
        ctx.add_init_script(init_script)
    page = ctx.new_page()
    page.errors = []
    page.on("console", lambda m: m.type == "error" and page.errors.append(m.text))
    page.on("pageerror", lambda e: page.errors.append(str(e)))
    if media:
        page.emulate_media(**media)
    return page


def emulate_features(page, features):
    """Emulate CSS media features Playwright has no option for (e.g. reduced transparency)."""
    cdp = page.context.new_cdp_session(page)
    cdp.send("Emulation.setEmulatedMedia", {"features": features})
    return cdp


def goto(page, route):
    page.goto(f"{BASE}/#{route}")
    page.wait_for_load_state("networkidle")
    page.wait_for_timeout(400)


def create_trip(page):
    if not page.url.startswith(BASE):
        goto(page, "home")
    trip = page.evaluate(
        """async () => {
            await fetch('/api/profile', {method: 'POST', headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({name: 'Aanya Rao', home: 'Bengaluru',
                                    style: {name: 'Heritage hunter', pace: 'Balanced', interests: ['Heritage', 'Food']}})});
            const r = await fetch('/api/trips', {method: 'POST', headers: {'Content-Type': 'application/json'},
              body: JSON.stringify({city: 'Udaipur', date: '2026-12-25', members: ['Aanya', 'Rohan', 'Kabir', 'Isha'],
                                    interests: ['Heritage', 'Food']})});
            const j = await r.json();
            if (!r.ok) throw new Error(JSON.stringify(j));
            return j.id;
        }"""
    )
    page.reload()  # the app loads its trip list once; reload so it sees the new trip
    page.wait_for_load_state("networkidle")
    return trip


def check_kit(browser, ctx):
    page = open_page(browser)
    goto(page, "kit")
    expect(page.locator(".tt-kit").is_visible(), ".tt-kit not visible")
    for section in ("buttons", "chips", "segmented", "stepper"):
        expect(page.locator(f'[data-kit="{section}"]').count() == 1, f"kit section {section} missing")
    unnamed = page.evaluate(
        """() => [...document.querySelectorAll('.tt-kit button')]
              .filter(b => !b.textContent.trim() && !b.getAttribute('aria-label')).length"""
    )
    expect(unnamed == 0, f"{unnamed} kit buttons have neither text nor aria-label")
    page.screenshot(path=str(SHOTS / "kit.png"), full_page=True)
    return page.errors


def check_segmented_keyboard(browser, ctx):
    page = open_page(browser)
    goto(page, "kit")
    radios = page.locator('[data-kit="segmented"] [role="radiogroup"]').first.locator('[role="radio"]')
    expect(radios.count() >= 2, "segmented control needs at least two options")
    radios.nth(0).click()
    radios.nth(0).focus()
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(100)
    expect(radios.nth(1).get_attribute("aria-checked") == "true", "ArrowRight did not select the second option")
    expect(page.evaluate("document.activeElement.getAttribute('aria-checked')") == "true", "focus did not follow selection")
    page.keyboard.press("ArrowLeft")
    page.wait_for_timeout(100)
    expect(radios.nth(0).get_attribute("aria-checked") == "true", "ArrowLeft did not select the first option")
    return page.errors


def check_calendar_keyboard(browser, ctx):
    page = open_page(browser)
    goto(page, "kit")
    cal = page.locator('[data-kit="calendar"]')
    day = lambda iso: cal.locator(f'[data-date="{iso}"]')
    expect(day("2026-12-09").is_disabled(), "past day 9 Dec should be disabled")
    day("2026-12-25").click()
    day("2026-12-25").focus()
    page.keyboard.press("ArrowRight")
    page.keyboard.press("ArrowRight")
    page.keyboard.press("Enter")
    page.wait_for_timeout(150)
    expect(day("2026-12-27").get_attribute("aria-pressed") == "true", "27 Dec not selected as the end")
    expect("2 nights" in cal.inner_text(), "readout does not say 2 nights")
    expect("is-in" in (day("2026-12-26").get_attribute("class") or ""), "26 Dec not marked inside the range")
    cal.get_by_role("button", name="Next month").click()
    page.wait_for_timeout(500)
    expect("January 2027" in cal.inner_text(), "next month heading is not January 2027")
    # Arrow keys keep working after a month change, from whichever day has focus.
    day("2027-01-11").focus()
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(350)
    expect(page.evaluate("document.activeElement.dataset.date") == "2027-01-12",
           "ArrowRight after changing month did not move to 12 Jan")
    expect("January 2027" in cal.inner_text(), "arrow key after a month change jumped to another month")
    day("2027-01-31").focus()
    page.keyboard.press("ArrowDown")
    page.wait_for_timeout(450)
    page.keyboard.press("ArrowRight")
    page.wait_for_timeout(450)
    expect(page.evaluate("document.activeElement.dataset.date") == "2027-02-08",
           "after crossing into February by keyboard, ArrowRight did not reach 8 Feb")
    return page.errors


def check_sheet_keyboard(browser, ctx):
    page = open_page(browser)
    goto(page, "kit")
    opener = page.locator('[data-kit="open-sheet"]')
    opener.click()
    page.wait_for_timeout(500)
    dialog = page.locator('[role="dialog"][aria-modal="true"]')
    expect(dialog.is_visible(), "sheet did not open")
    expect(page.evaluate("!!document.activeElement.closest('[role=dialog]')"), "focus did not move into the sheet")
    inside = "!!document.activeElement.closest('[role=dialog]')"
    page.locator('[role="dialog"] button').last.focus()
    page.keyboard.press("Tab")
    expect(page.evaluate(inside), "Tab from the last control left the sheet")
    page.locator('[role="dialog"] button:not([disabled])').first.focus()
    page.keyboard.press("Shift+Tab")
    expect(page.evaluate(inside) and page.evaluate("document.activeElement.tagName") == "BUTTON",
           "Shift+Tab from the first control did not wrap to a button in the sheet")
    page.keyboard.press("Escape")
    page.wait_for_timeout(700)
    expect(dialog.count() == 0, "Escape did not close the sheet")
    expect(page.evaluate("document.activeElement.dataset.kit") == "open-sheet", "focus did not return to the opener")
    page.locator('[data-kit="show-toast"]').click()
    page.wait_for_timeout(400)
    toast = page.locator(".tt-toast")
    expect(toast.is_visible(), "toast did not appear")
    expect(toast.get_by_role("button", name="Undo").count() == 1, "toast has no Undo action")
    return page.errors


def check_nav_overlap(browser, ctx):
    page = open_page(browser)
    trip = ctx["create_trip"](page)
    for route in ("home", "trips", f"trip/{trip}", f"trip/{trip}/money", "map", "community", "profile"):
        goto(page, route)
        page.wait_for_timeout(500)
        expect(page.locator(".tt-nav").is_visible(), f"navbar not visible on #{route}")
        page.evaluate("window.scrollTo({top: document.documentElement.scrollHeight, behavior: 'instant'})")
        page.wait_for_timeout(400)
        covered = page.evaluate(
            """() => {
                const els = [...document.querySelectorAll('.tt-screen:not([inert]) :is(a, button, input, textarea, [tabindex="0"])')]
                  .filter(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0
                                 && getComputedStyle(e).visibility !== 'hidden' && !e.closest('[role=dialog], .tt-map-sheet')
                                 // a chip scrolled sideways out of its rail is off screen, not under the bar
                                 && r.left + r.width / 2 >= 0 && r.left + r.width / 2 <= innerWidth; });
                // the control lowest on the page is the one the navbar could cover
                const last = els.reduce((a, e) => (!a || e.getBoundingClientRect().bottom >= a.getBoundingClientRect().bottom ? e : a), null);
                if (!last) return 'no control on screen';
                const r = last.getBoundingClientRect();
                if (r.bottom > innerHeight + 1) return '';  // still below the fold: not a fixed overlap
                // nothing reaches down to the navbar (the map keeps its controls at the top): nothing to cover
                if (r.bottom <= document.querySelector('.tt-nav').getBoundingClientRect().top) return '';
                const hit = document.elementFromPoint(r.left + r.width / 2, Math.min(r.top + r.height / 2, innerHeight - 1));
                return hit && (hit === last || last.contains(hit)) ? '' : (last.getAttribute('aria-label') || last.textContent || last.tagName).trim().slice(0, 40);
            }"""
        )
        expect(not covered, f"#{route}: last control is covered by the navbar: {covered}")
    for route in ("plan", f"place/udaipur-1", "onboarding"):
        goto(page, route)
        page.wait_for_timeout(400)
        expect(page.locator(".tt-nav").count() == 0, f"navbar should be hidden on #{route}")
    return page.errors


def check_nav_fallback(browser, ctx):
    page = open_page(browser)
    emulate_features(page, [{"name": "prefers-reduced-transparency", "value": "reduce"}])
    ctx["create_trip"](page)
    goto(page, "trips")
    page.wait_for_timeout(400)
    style = page.evaluate(
        "(() => { const s = getComputedStyle(document.querySelector('.tt-nav')); return [s.backdropFilter, s.backgroundColor]; })()"
    )
    expect(style[0] in ("none", ""), f"navbar still uses backdrop-filter: {style[0]}")
    expect(style[1].startswith("rgb(") or style[1].endswith(", 1)"), f"navbar background not opaque: {style[1]}")
    page.screenshot(path=str(SHOTS / "nav-fallback.png"))
    return page.errors


def check_kit_reduced(browser, ctx):
    page = open_page(browser, media={"reduced_motion": "reduce"})
    emulate_features(page, [{"name": "prefers-reduced-motion", "value": "reduce"},
                            {"name": "prefers-reduced-transparency", "value": "reduce"}])
    goto(page, "kit")
    radios = page.locator('[data-kit="segmented"] [role="radiogroup"]').first.locator('[role="radio"]')
    radios.nth(3).click()
    page.wait_for_timeout(50)
    transform = page.evaluate(
        "getComputedStyle(document.querySelector('[data-kit=segmented] .tt-seg-lens')).transform"
    )
    expect(transform in ("none", "matrix(1, 0, 0, 1, 0, 0)"), f"lens still animating under reduced motion: {transform}")
    page.screenshot(path=str(SHOTS / "kit-reduced.png"), full_page=True)
    return page.errors


def open_trip(page, trip):
    goto(page, "trips")
    page.wait_for_timeout(500)
    page.evaluate(f"location.hash = 'trip/{trip}'")
    page.wait_for_function("location.hash.startsWith('#trip/')", timeout=5000)
    page.wait_for_timeout(700)


def screen_ok(page):
    return page.evaluate(
        """() => { const s = document.querySelector('.tt-screen:not([inert])');
                   if (!s) return 'no screen';
                   const r = s.getBoundingClientRect(), o = getComputedStyle(s).opacity;
                   return s.innerText.trim().length > 0 && r.height > 200 && +o > 0.99 && Math.abs(r.left) < 2 ? '' :
                          `text=${s.innerText.trim().length} h=${Math.round(r.height)} opacity=${o} left=${Math.round(r.left)}`; }"""
    )


def check_back_forward(browser, ctx):
    page = open_page(browser)
    trip = ctx["create_trip"](page)
    open_trip(page, trip)
    page.go_back()
    page.wait_for_timeout(800)
    expect(page.evaluate("location.hash") == "#trips", "back did not return to #trips")
    expect(not screen_ok(page), f"Trips screen not shown after going back: {screen_ok(page)}")
    page.go_forward()
    page.wait_for_timeout(800)
    expect(page.evaluate("location.hash").startswith("#trip/"), "forward did not reopen the trip")
    expect(not screen_ok(page), f"trip screen not shown after forward: {screen_ok(page)}")
    goto(page, "story/missing")
    page.wait_for_timeout(800)
    expect(page.locator(".tt-toast").is_visible(), "missing story link shows no message")
    page.goto(f"{ctx['base']}/#join/bad")
    page.wait_for_timeout(1500)
    expect(page.evaluate("location.hash") == "#home", "a bad join link did not land on #home")
    expect(page.locator(".tt-toast").is_visible(), "a bad join link shows no message")
    # The app logs failed API calls (404/400) for the bad links above.
    return [e for e in page.errors if "Failed to load resource" not in e]


def check_transitions_scrolled(browser, ctx):
    """Switching tabs from a scrolled page: no visible scroll jump, and the navbar lens stays in the bar."""
    page = open_page(browser)
    ctx["create_trip"](page)
    goto(page, "home")
    page.wait_for_timeout(800)
    page.evaluate("window.scrollTo({top: 900, behavior: 'instant'})")
    page.wait_for_timeout(300)
    # where the lens rests inside the bar, so the check measures movement, not the bar's padding
    rest = page.evaluate("() => document.querySelector('.tt-nav-lens').getBoundingClientRect().top"
                         " - document.querySelector('.tt-nav').getBoundingClientRect().top")
    # The navbar answers the tap at once; the next screen follows a few frames later (it is built in
    # the background), so the leaving screen is marked and only the entering one is measured.
    page.evaluate("document.querySelector('.tt-screen').dataset.leaving = '1'")
    page.get_by_role("button", name="Trips").click()
    samples = []
    for _ in range(14):
        samples.append(page.evaluate(
            """() => { const nav = document.querySelector('.tt-nav').getBoundingClientRect();
                       const lens = document.querySelector('.tt-nav-lens')?.getBoundingClientRect();
                       const s = document.querySelector('.tt-screen:not([inert]):not([data-leaving])')?.getBoundingClientRect();
                       return [lens ? lens.top - nav.top : 0, s ? s.top : null, scrollY]; }"""))
        page.wait_for_timeout(30)
    lens_off = max(abs(x[0] - rest) for x in samples)
    tops = [round(x[1]) for x in samples if x[1] is not None]
    expect(len(tops) >= 10, f"the entering screen showed up late: {len(tops)} of 14 samples")
    expect(lens_off <= 8, f"navbar lens left the bar by {lens_off:.0f}px during the switch")
    expect(max(tops) - min(tops) <= 4, f"entering screen moved vertically during the switch: {tops}")
    return page.errors


def drag_from_edge(page):
    page.mouse.move(4, 420)
    page.mouse.down()
    for i in range(1, 13):
        page.mouse.move(4 + i * 26, 420)
        page.wait_for_timeout(16)
    page.mouse.up()


def check_swipe_back(browser, ctx):
    page = open_page(browser, init_script="Object.defineProperty(navigator, 'standalone', {get: () => true})")
    trip = ctx["create_trip"](page)
    open_trip(page, trip)
    page.mouse.move(4, 420)
    page.mouse.down()
    for i in range(1, 7):
        page.mouse.move(4 + i * 10, 420)
        page.wait_for_timeout(60)
    page.mouse.up()
    page.wait_for_timeout(900)
    expect(page.evaluate("location.hash").startswith("#trip/"), "a short, slow edge drag went back")
    x = page.evaluate("getComputedStyle(document.querySelector('.tt-screen:not([inert])')).transform")
    expect(x in ("none", "matrix(1, 0, 0, 1, 0, 0)"), f"screen did not spring back after a short drag: {x}")
    drag_from_edge(page)
    page.wait_for_timeout(1000)
    expect(page.evaluate("location.hash") == "#trips", "edge swipe did not go back when installed")
    errors = list(page.errors)
    plain = open_page(browser)
    trip2 = ctx["create_trip"](plain)
    open_trip(plain, trip2)
    drag_from_edge(plain)
    plain.wait_for_timeout(1000)
    expect(plain.evaluate("location.hash").startswith("#trip/"), "edge swipe navigated in a browser tab")
    return errors + plain.errors


CHECKS = {name[6:]: fn for name, fn in globals().items() if name.startswith("check_")}


def main(argv):
    names = list(CHECKS) if argv == ["all"] else argv
    unknown = [n for n in names if n not in CHECKS]
    if not names or unknown:
        print("Unknown check(s): %s\nAvailable: %s" % (", ".join(unknown) or "(none given)", ", ".join(CHECKS)))
        return 2
    SHOTS.mkdir(parents=True, exist_ok=True)
    failed = 0
    with tempfile.TemporaryDirectory() as data_dir:
        server = start_server(data_dir)
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch()
                ctx = {"base": BASE, "open_page": lambda **kw: open_page(browser, **kw), "create_trip": create_trip}
                for name in names:
                    try:
                        result = CHECKS[name](browser, ctx)
                        errors = result or []
                        expect(not errors, "console errors: " + " | ".join(errors))
                        print(f"PASS {name}")
                    except Exception as e:  # noqa: BLE001 - report every failure
                        failed += 1
                        print(f"FAIL {name}: {e}")
                browser.close()
        finally:
            server.terminate()
            server.wait(timeout=10)
    return 1 if failed else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
