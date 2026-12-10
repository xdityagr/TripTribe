import test from "node:test";
import assert from "node:assert/strict";
import {
  seats, needsClaim, seatsSupported, seatLine, voteRows, votedAfter, topVoted, inviteLink, storyLink, interestIcon,
} from "./people-seats.js";

const base = {
  members: ["Aanya", "Rohan", "Kabir"],
  days: [[{ id: "u1", arrival: 600, status: "Planned" }, { id: "u2", arrival: 720, status: "Visited" }], []],
  votes: { u1: ["a", "b"], u2: ["c"] },
  preferences: { Rohan: ["Food"] },
};
const places = { u1: { name: "City Palace Udaipur", tag: "Heritage" }, u2: { name: "Gangaur Ghat", tag: "Nature" } };

test("seats mark you, the organiser, claims, UPI and interests", () => {
  const t = { ...base, me: "Rohan", owner: false, claims: { Aanya: true }, upi: { Rohan: "rohan@okaxis" } };
  const s = seats(t);
  assert.deepEqual(s.map((x) => x.you), [false, true, false]);
  assert.deepEqual(s.map((x) => x.organiser), [true, false, false]);
  assert.deepEqual(s.map((x) => x.claimed), [true, true, false]);
  assert.equal(s[1].upi, "rohan@okaxis");
  assert.equal(s[1].interest, "Food");
  assert.equal(seatLine(s[0]), "Seat 1 · on board");
  assert.equal(seatLine(s[1]), "Seat 2 · on board");
  assert.equal(seatLine(s[2]), "Seat 3 · open seat");
});

test("claim your seat only when the server knows seats, you have none and one is free", () => {
  assert.equal(seatsSupported(base), false);
  assert.equal(needsClaim(base), false); // older server: no prompt
  assert.equal(needsClaim({ ...base, me: null, claims: { Aanya: true } }), true);
  assert.equal(needsClaim({ ...base, me: "Rohan", claims: {} }), false);
  assert.equal(needsClaim({ ...base, me: null, claims: { Aanya: true, Rohan: true, Kabir: true } }), false);
});

test("vote rows per day with counts and your own votes", () => {
  const rows = voteRows(base, places, 0, new Set(["u2"]));
  assert.deepEqual(rows.map((r) => [r.name, r.votes, r.mine]), [["City Palace Udaipur", 2, false], ["Gangaur Ghat", 1, true]]);
  assert.deepEqual(voteRows(base, places, 1), []);
  assert.deepEqual(voteRows(base, places, 5), []);
});

test("the vote count after a toggle says which way it went", () => {
  assert.equal(votedAfter(1, 2, false), true);
  assert.equal(votedAfter(2, 1, true), false);
  assert.equal(votedAfter(2, 2, true), true);
});

test("top voted stop", () => {
  assert.deepEqual(topVoted(base, places), { id: "u1", name: "City Palace Udaipur", votes: 2 });
  assert.equal(topVoted({ votes: {} }, places), null);
});

test("links and icons", () => {
  assert.equal(inviteLink("http://x", "tok"), "http://x/#join/tok");
  assert.equal(inviteLink("http://x", null), null);
  assert.equal(storyLink("http://x", "k"), "http://x/#story/k");
  assert.equal(interestIcon("Food"), "bowl");
  assert.equal(interestIcon("Lakes"), "spark");
});
