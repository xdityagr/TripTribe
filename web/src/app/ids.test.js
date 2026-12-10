import { test } from "node:test";
import assert from "node:assert/strict";
import { isId, idPath, routeFromHash } from "./ids.js";

const real = "tWwq3R0-Zb_8kPq2LmN4O4Ew"; // the shape uid() makes: 24 URL-safe base64 characters

test("ids the server makes pass", () => {
  assert.equal(isId(real), true);
  assert.equal(isId("-dash-first"), true);
  assert.equal(isId("a".repeat(64)), true);
});

test("anything that could change the request is refused", () => {
  for (const bad of ["", "../auth/signout", "..", "a/b", "a?b=1", "a#b", "a%2Fb", "a b", "a.b", "a".repeat(65), null, 7])
    assert.equal(isId(bad), false, String(bad));
});

test("an id goes into a path encoded, and a bad one never does", () => {
  assert.equal(idPath("trips", real), `trips/${real}`);
  assert.equal(idPath("trips", real, "action"), `trips/${real}/action`);
  assert.throws(() => idPath("join", "../auth/signout"), /isn't right/);
});

test("links with good ids open where they point", () => {
  assert.deepEqual(routeFromHash(`#join/${real}`), { route: `join/${real}`, refused: false });
  assert.deepEqual(routeFromHash(`#trip/${real}/money`), { route: `trip/${real}/money`, refused: false });
  assert.deepEqual(routeFromHash(`#post/${real}`), { route: `post/${real}`, refused: false });
  assert.deepEqual(routeFromHash(`#story/${real}`), { route: `story/${real}`, refused: false });
  assert.deepEqual(routeFromHash("#user/Asha.k_9"), { route: "user/Asha.k_9", refused: false });
  assert.deepEqual(routeFromHash("#user/%40asha"), { route: "user/@asha", refused: false });
});

test("routes without ids are left alone", () => {
  assert.deepEqual(routeFromHash(""), { route: "home", refused: false });
  assert.deepEqual(routeFromHash("#"), { route: "home", refused: false });
  for (const r of ["home", "community", "profile/settings", "plan/Kochi", "guide/Kochi", "place/fort-kochi", "trips"])
    assert.deepEqual(routeFromHash("#" + r), { route: r, refused: false });
});

test("crafted links go home instead", () => {
  for (const bad of ["#join/..%2Fauth%2Fsignout", "#join/", "#join", "#trip/..%2F..%2Fauth", "#trip/a%3Fb",
    "#post/a%2Fdelete", "#story/x%23y", "#user/..%2Fpeople", "#user/a%20b", "#join/%E0%A4%A",
    `#trip/${real}/..%2F..%2Fauth`, `#trip/${real}/people/extra`])
    assert.deepEqual(routeFromHash(bad), { route: "home", refused: true }, bad);
});
