import test from "node:test";
import assert from "node:assert/strict";
import { isUpiId, normalizeUpi, upiLink, reminderText } from "./money-upi.js";
import { pressKey, toPaise, displayAmount, fromPaise } from "./money-keypad.js";
import { shareOrCopy } from "./money-share.js";

test("UPI ids", () => {
  assert.ok(isUpiId("rohan.k@okaxis"));
  assert.ok(isUpiId(" 9876543210@YBL "));
  assert.ok(!isUpiId("rohan"));
  assert.ok(!isUpiId("rohan@"));
  assert.ok(!isUpiId("@okaxis"));
  assert.ok(isUpiId("ro han@ok axis")); // stray spaces are squeezed out first
  assert.equal(normalizeUpi(" Rohan@OKAxis "), "rohan@okaxis");
});

test("UPI pay link carries payee, name, amount in rupees and INR", () => {
  assert.equal(
    upiLink({ pa: "rohan@okaxis", pn: "Rohan Mehta", paise: 346000 }),
    "upi://pay?pa=rohan@okaxis&pn=Rohan%20Mehta&am=3460.00&cu=INR",
  );
  assert.equal(
    upiLink({ pa: "a@b", pn: "A&B", paise: 5, tn: "Udaipur trip" }),
    "upi://pay?pa=a@b&pn=A%26B&am=0.05&cu=INR&tn=Udaipur%20trip",
  );
});

test("reminder names each friend's amount and your UPI id", () => {
  const text = reminderText({
    city: "Udaipur", me: "Aanya Rao",
    owedBy: [{ name: "Rohan", paise: 346000 }, { name: "Kabir Shah", paise: 218000 }],
    myUpi: "aanya@okicici",
  });
  assert.equal(text, "Quick nudge from our Udaipur trip: time to settle up with Aanya.\nRohan ₹3,460 · Kabir ₹2,180\nUPI: aanya@okicici");
  assert.ok(!reminderText({ city: "Udaipur", me: "Aanya", owedBy: [], myUpi: "bad" }).includes("UPI"));
});

test("keypad builds an amount string", () => {
  let v = "";
  for (const k of ["1", "2", "0", "0", ".", "5"]) v = pressKey(v, k);
  assert.equal(v, "1200.5");
  assert.equal(pressKey("1200.55", "1"), "1200.55"); // two decimals at most
  assert.equal(pressKey("12.5", "."), "12.5"); // one point
  assert.equal(pressKey("", "."), "0.");
  assert.equal(pressKey("0", "7"), "7"); // no leading zero
  assert.equal(pressKey("9999999", "9"), "9999999"); // seven rupee digits at most
  assert.equal(pressKey("12", "back"), "1");
  assert.equal(pressKey("", "back"), "");
  assert.equal(pressKey("12", "x"), "12");
});

test("keypad string to paise and back", () => {
  assert.equal(toPaise("1200.5"), 120050);
  assert.equal(toPaise("1200.05"), 120005);
  assert.equal(toPaise("0."), 0);
  assert.equal(toPaise(""), 0);
  assert.equal(toPaise("."), 0);
  assert.equal(fromPaise(120050), "1200.5");
  assert.equal(fromPaise(120005), "1200.05");
  assert.equal(fromPaise(120000), "1200");
  assert.equal(fromPaise(0), "");
});

test("amount display uses Indian grouping", () => {
  assert.equal(displayAmount("120000.5"), "1,20,000.5");
  assert.equal(displayAmount(""), "0");
  assert.equal(displayAmount("12."), "12.");
});

test("share falls back to copying, and a cancelled share is not copied", async () => {
  let copied = null;
  const clip = { clipboard: { writeText: async (t) => (copied = t) } };
  assert.equal(await shareOrCopy({ text: "hi", url: "u" }, clip), "copied");
  assert.equal(copied, "hi\nu");
  const sharer = { share: async () => {}, ...clip };
  assert.equal(await shareOrCopy({ text: "hi" }, sharer), "shared");
  const cancel = { share: async () => { throw Object.assign(new Error("x"), { name: "AbortError" }); }, ...clip };
  copied = null;
  assert.equal(await shareOrCopy({ text: "hi" }, cancel), "cancelled");
  assert.equal(copied, null);
  assert.equal(await shareOrCopy({ text: "hi" }, {}), "failed");
});
