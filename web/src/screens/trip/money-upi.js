// UPI links, UPI id checks and the "Remind" message. Pure, no DOM.
import { firstName, inrPaise } from "../../app/format.js";

// A UPI id (VPA): a handle, "@", then the bank's handle. "rohan.k@okaxis", "98xxxxxx10@ybl".
const VPA = /^[a-z0-9][a-z0-9._-]{1,255}@[a-z][a-z0-9.-]{1,63}$/i;
export const normalizeUpi = (value) => String(value || "").trim().replace(/\s+/g, "").toLowerCase();
export const isUpiId = (value) => VPA.test(normalizeUpi(value));

// upi://pay?pa=<id>&pn=<name>&am=<rupees>&cu=INR[&tn=<note>]. The "@" stays readable: some UPI apps
// reject a percent-encoded payee address.
export function upiLink({ pa, pn, paise, tn }) {
  const enc = (v) => encodeURIComponent(v).replace(/%40/g, "@");
  const q = [
    ["pa", normalizeUpi(pa)],
    ["pn", pn || ""],
    ["am", ((paise || 0) / 100).toFixed(2)],
    ["cu", "INR"],
  ];
  if (tn) q.push(["tn", tn.slice(0, 80)]);
  return "upi://pay?" + q.map(([k, v]) => `${k}=${enc(v)}`).join("&");
}

// The nudge "Remind" shares: who owes what, and how to pay you.
export function reminderText({ city, me, owedBy, myUpi }) {
  const lines = owedBy.map((p) => `${firstName(p.name)} ${inrPaise(p.paise)}`);
  const who = me ? firstName(me) : "me";
  const trip = city ? `our ${city} trip` : "our trip";
  const head = `Quick nudge from ${trip}: time to settle up with ${who}.`;
  const pay = myUpi && isUpiId(myUpi) ? `UPI: ${normalizeUpi(myUpi)}` : "";
  return [head, lines.join(" · "), pay].filter(Boolean).join("\n");
}
