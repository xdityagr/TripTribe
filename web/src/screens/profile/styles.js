// Travel styles a person can pick on their profile. Saved as data.style = { name, pace, interests }.
// `city` picks the stamp's photo (through cityPhoto, so real photos swap in later).
// Mirrors the onboarding list (screens/home/styles.js on the Home builder's branch) so a style
// picked in onboarding reads the same here; the integrator can make this import that file.

export const STYLES = [
  { name: "Heritage hunter", line: "Slow mornings, long lunches and always one more fort.", pace: "Relaxed", interests: ["Heritage", "History", "Food"], city: "Jaipur" },
  { name: "Food trail", line: "The day is planned around lunch, then walked off in the market.", pace: "Balanced", interests: ["Food", "Shopping"], city: "Panaji" },
  { name: "Slow wanderer", line: "Late starts, long walks and golden hour by the water.", pace: "Relaxed", interests: ["Nature", "Food"], city: "Kochi" },
  { name: "Craft collector", line: "Workshops, weavers and a bag that will not quite close.", pace: "Balanced", interests: ["Craft", "Shopping"], city: "Udaipur" },
  { name: "History buff", line: "Museums at opening time, monuments until closing.", pace: "Packed", interests: ["History", "Heritage"], city: "Delhi" },
  { name: "See-it-all", line: "Up at dawn, every sight on the list, no regrets.", pace: "Packed", interests: ["Heritage", "Nature", "Food", "Shopping"], city: "Mysuru" },
];

export const PACE_LABEL = { Relaxed: "Easy pace", Balanced: "Balanced pace", Packed: "Packed days" };
const PACE_LINE = { Relaxed: "at an easy pace", Balanced: "at a balanced pace", Packed: "with packed days" };
const INTEREST_CITY = { Heritage: "Jaipur", History: "Delhi", Food: "Kochi", Nature: "Udaipur", Craft: "Mysuru", Shopping: "Jaipur" };

// Everything the stamp card shows for a saved style, including one we don't know by name.
export function describeStyle(style) {
  if (!style || typeof style !== "object" || !style.name) return null;
  const known = STYLES.find((s) => s.name === style.name);
  const interests = Array.isArray(style.interests) && style.interests.length ? style.interests : known?.interests || [];
  const pace = style.pace || known?.pace || "Balanced";
  return {
    name: style.name,
    line: known?.line || `${interests.slice(0, 2).join(" and ") || "A bit of everything"}, ${PACE_LINE[pace] || "at your own pace"}.`,
    pace,
    interests,
    traits: [...interests.slice(0, 2), PACE_LABEL[pace] || pace],
    city: known?.city || INTEREST_CITY[interests[0]] || "Udaipur",
  };
}

// The style payload POST /api/profile takes.
export const stylePayload = (s) => ({ name: s.name, pace: s.pace, interests: [...s.interests] });

// The learned preferences (data.dna) as a style, so they can be kept as one.
export function styleFromDna(dna) {
  if (!dna || (!dna.pace && !dna.interests?.length)) return null;
  const interests = Array.isArray(dna.interests) ? dna.interests : [];
  const pace = dna.pace || "Balanced";
  const match = STYLES.find((s) => s.pace === pace && interests.length && s.interests[0] === interests[0]);
  return match ? stylePayload(match) : { name: "My own pace", pace, interests };
}
