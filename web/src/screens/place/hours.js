// Opening hours, "open now", and the estimated quiet hours. Times are minutes after midnight.

// 600 -> "10 am", 720 -> "12 pm", 1050 -> "5:30 pm"
export function hourLabel(min) {
  const h = Math.floor(min / 60) % 24, m = Math.round(min % 60);
  const h12 = ((h + 11) % 12) + 1;
  return `${h12}${m ? ":" + String(m).padStart(2, "0") : ""} ${h < 12 ? "am" : "pm"}`;
}

export const hoursLabel = (opens, closes) => `${hourLabel(opens)} – ${hourLabel(closes)}`;

// { open, label } for a place at `now` minutes.
export function openState(place, now) {
  if (now >= place.opens && now < place.closes) {
    return { open: true, label: place.closes - now <= 60 ? `Closes ${hourLabel(place.closes)}` : "Open now" };
  }
  if (now < place.opens) return { open: false, label: `Opens ${hourLabel(place.opens)}` };
  return { open: false, label: `Opens ${hourLabel(place.opens)} tomorrow` };
}

export const nowMinutes = (d = new Date()) => d.getHours() * 60 + d.getMinutes();

// The crowd curve is an estimate from opening hours only: quiet at opening,
// busiest early afternoon, easing off towards closing. The first one or two hours
// are "usually quieter".
export function bestTime(place) {
  const first = Math.floor(place.opens / 60);
  const last = Math.ceil(place.closes / 60); // exclusive
  const span = Math.max(1, last - first);
  const step = span > 9 ? 2 : 1;
  const quietHours = span >= 5 ? 2 : 1;
  const quietCols = Math.max(1, Math.round(quietHours / step));
  const peak = Math.min(Math.max(14, first + 2.5), last - 1);
  const sigma = Math.max(1.4, span / 5);
  const columns = [];
  for (let h = first; h < last; h += step) {
    const i = columns.length;
    const quiet = i < quietCols;
    const mid = h + step / 2;
    let level = 0.15 + 0.85 * Math.exp(-((mid - peak) ** 2) / (2 * sigma * sigma));
    if (quiet) level = Math.min(level, 0.22 + 0.1 * i);
    columns.push({ hour: h, label: String(((h + 11) % 12) + 1), level: Math.round(level * 100) / 100, quiet });
  }
  return {
    columns,
    quietCols,
    headline: `${hourLabel(place.opens)}, before the crowds`,
    quietLabel: quietHours === 2
      ? `${hourLabel(first * 60)} – ${hourLabel((first + 2) * 60)}`
      : `${hourLabel(first * 60)} – ${hourLabel((first + 1) * 60)}`,
  };
}

// Notes are short editorial paragraphs; the first sentence is the tagline.
const SENTENCES = /(?<=[.!?])\s+(?=[A-Z0-9“"‘'])/;
export function firstSentence(note = "") {
  return note.trim().split(SENTENCES)[0] || "";
}
export function restOfNote(note = "") {
  return note.trim().split(SENTENCES).slice(1).join(" ");
}

// Spoken length at an unhurried 150 words a minute.
export function listenLabel(text = "") {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const secs = Math.max(5, Math.round((words / 150) * 60 / 5) * 5);
  return secs < 60 ? `${secs} sec` : `${Math.round(secs / 60)} min`;
}
