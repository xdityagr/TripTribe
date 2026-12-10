import test from "node:test";
import assert from "node:assert/strict";
import { hourLabel, hoursLabel, openState, bestTime, firstSentence, restOfNote, listenLabel } from "./hours.js";

const palace = { opens: 600, closes: 1020, minutes: 100 };

test("hour labels drop :00 and use am/pm", () => {
  assert.equal(hourLabel(600), "10 am");
  assert.equal(hourLabel(720), "12 pm");
  assert.equal(hourLabel(0), "12 am");
  assert.equal(hourLabel(1050), "5:30 pm");
  assert.equal(hoursLabel(600, 1020), "10 am – 5 pm");
});

test("open state before, during, near closing and after", () => {
  assert.deepEqual(openState(palace, 540), { open: false, label: "Opens 10 am" });
  assert.deepEqual(openState(palace, 600), { open: true, label: "Open now" });
  assert.deepEqual(openState(palace, 990), { open: true, label: "Closes 5 pm" });
  assert.deepEqual(openState(palace, 1020), { open: false, label: "Opens 10 am tomorrow" });
});

test("best time: one column per opening hour, the first two quiet", () => {
  const b = bestTime(palace);
  assert.deepEqual(b.columns.map((c) => c.label), ["10", "11", "12", "1", "2", "3", "4"]);
  assert.equal(b.quietCols, 2);
  assert.deepEqual(b.columns.map((c) => c.quiet), [true, true, false, false, false, false, false]);
  const busiest = Math.max(...b.columns.map((c) => c.level));
  assert.ok(b.columns[0].level < busiest && b.columns[1].level < busiest);
  assert.ok(b.columns.every((c) => c.level > 0 && c.level <= 1));
  assert.equal(b.headline, "10 am, before the crowds");
  assert.equal(b.quietLabel, "10 am – 12 pm");
});

test("best time: long days step by two hours, short days have one quiet hour", () => {
  const long = bestTime({ opens: 420, closes: 1140 }); // 7 am to 7 pm
  assert.ok(long.columns.length <= 9);
  assert.equal(long.columns[1].hour - long.columns[0].hour, 2);
  assert.equal(long.quietCols, 1);
  const short = bestTime({ opens: 600, closes: 780 });
  assert.equal(short.quietCols, 1);
  assert.equal(short.columns.length, 3);
});

test("notes split into a tagline and the rest", () => {
  const note = "The small windows look onto the old city. Pause across the street to see the facade.";
  assert.equal(firstSentence(note), "The small windows look onto the old city.");
  assert.equal(restOfNote(note), "Pause across the street to see the facade.");
  assert.equal(restOfNote("Only one sentence."), "");
  assert.equal(firstSentence(""), "");
});

test("listen label", () => {
  assert.equal(listenLabel("one two three"), "5 sec");
  assert.equal(listenLabel(Array(40).fill("w").join(" ")), "15 sec");
  assert.equal(listenLabel(Array(300).fill("w").join(" ")), "2 min");
});
