// Travel styles: the stamps people pick in onboarding. Each maps to a pace and interests
// in the API's words, and is saved as { name, pace, interests }.
export const STYLES = [
  {
    name: "Heritage hunter",
    pace: "Relaxed",
    interests: ["Heritage", "History", "Food"],
    line: "Slow mornings, long lunches and always one more fort.",
    city: "Jaipur",
    value: 2,
  },
  {
    name: "Food trail",
    pace: "Balanced",
    interests: ["Food", "Shopping"],
    line: "The day is planned around lunch, then walked off in the market.",
    city: "Panaji",
    value: 3,
  },
  {
    name: "Slow wanderer",
    pace: "Relaxed",
    interests: ["Nature", "Food"],
    line: "Late starts, long walks and golden hour by the water.",
    city: "Kochi",
    value: 1,
  },
  {
    name: "Craft collector",
    pace: "Balanced",
    interests: ["Craft", "Shopping"],
    line: "Workshops, weavers and a bag that will not quite close.",
    city: "Udaipur",
    value: 5,
  },
  {
    name: "History buff",
    pace: "Packed",
    interests: ["History", "Heritage"],
    line: "Museums at opening time, monuments until closing.",
    city: "Delhi",
    value: 4,
  },
  {
    name: "See-it-all",
    pace: "Packed",
    interests: ["Heritage", "Nature", "Food", "Shopping"],
    line: "Up at dawn, every sight on the list, no regrets.",
    city: "Mysuru",
    value: 6,
  },
];

export const styleByName = (name) => STYLES.find((s) => s.name === name) || null;

export const PACE_LABEL = { Relaxed: "Easy pace", Balanced: "Balanced pace", Packed: "Packed days" };

// What the travel-style card shows: the saved style, filled in from the definitions above.
export function describeStyle(style) {
  if (!style || !style.name) return null;
  const def = styleByName(style.name);
  return {
    name: style.name,
    pace: style.pace || def?.pace || "Balanced",
    interests: style.interests?.length ? style.interests : def?.interests || [],
    line: def?.line || "Plans shaped around how you like to travel.",
    city: def?.city || null,
  };
}
