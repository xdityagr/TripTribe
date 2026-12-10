// Travel styles on the profile. Saved as data.style = { name, pace, interests }. The list itself is
// onboarding's (screens/home/styles.js), so a style picked there reads the same here; `city` picks
// the stamp's photo through cityPhoto.
import { PACE_LABEL, STYLES } from "../home/styles.js";

export { PACE_LABEL, STYLES };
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
