// "You're in": a city picked by hand on Home wins over the one the browser located,
// until the person asks for their real location again.
export const MANUAL_KEY = "tt.here.manual";

// After "Use my location": the hand-picked city goes only once the phone has said where it is
// ("away" too: you asked to follow the phone). Denied, failed or unsupported keeps your pick.
export const dropsManual = (status) => status === "here" || status === "away";

// The "Use my location" row is ticked only while Home really follows the phone.
export const followsPhone = ({ manual, located }) => !manual && located?.status === "here";

export function currentHere({ manual, located }) {
  return manual ? { status: "here", city: manual, manual: true } : located;
}

export const readManual = () => {
  try {
    return localStorage.getItem(MANUAL_KEY) || null;
  } catch {
    return null;
  }
};
export const writeManual = (city) => {
  try {
    if (city) localStorage.setItem(MANUAL_KEY, city);
    else localStorage.removeItem(MANUAL_KEY);
  } catch {}
};
