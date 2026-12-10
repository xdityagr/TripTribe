// The Add a bill keypad: the typed amount is a plain string such as "1200.5".
export const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", ".", "0", "back"];
const MAX_INT_DIGITS = 7; // up to ₹99,99,999.99, under the server's ₹1 crore cap

export function pressKey(value = "", key) {
  if (key === "back") return value.slice(0, -1);
  if (key === "clear") return "";
  const [int, dec] = value.split(".");
  if (key === ".") return dec !== undefined ? value : (int || "0") + ".";
  if (!/^\d$/.test(key)) return value;
  if (dec !== undefined) return dec.length >= 2 ? value : value + key;
  if (int === "0") return key;
  return int.length >= MAX_INT_DIGITS ? value : value + key;
}

export function toPaise(value = "") {
  if (!value || value === ".") return 0;
  const [int, dec = ""] = value.split(".");
  return Number(int || 0) * 100 + Number((dec + "00").slice(0, 2));
}

// "120000.5" -> "1,20,000.5" (Indian grouping, decimals as typed).
export function displayAmount(value = "") {
  if (!value) return "0";
  const [int, dec] = value.split(".");
  const grouped = Number(int || 0).toLocaleString("en-IN");
  return dec === undefined ? grouped : `${grouped}.${dec}`;
}

// Paise back to a keypad string: 120050 -> "1200.5", 120000 -> "1200".
export function fromPaise(paise = 0) {
  if (!paise) return "";
  const r = Math.floor(paise / 100), p = paise % 100;
  return p ? `${r}.${String(p).padStart(2, "0").replace(/0$/, "")}` : String(r);
}
