// "You're in": a city picked by hand on Home wins over the one the browser located,
// until the person asks for their real location again.
export const MANUAL_KEY = "tt.here.manual";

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
