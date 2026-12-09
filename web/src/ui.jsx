import React from "react";
import { TTIcon } from "./kit/icons";
import { LEGACY_ALIAS } from "./kit/icon-data.js";
export const money = (n) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(n);
export const time = (n) =>
  new Date(2000, 0, 1, 0, n).toLocaleTimeString("en-IN", {
    hour: "numeric",
    minute: "2-digit",
  });
export const photo = (city) => "/" + city.toLowerCase() + ".webp";
export const dayDate = (iso, d) => {
  const a = new Date(iso + "T12:00:00");
  a.setDate(a.getDate() + d);
  return a.toLocaleDateString("en-IN", { month: "short", day: "numeric" });
};
export async function api(path, body) {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await res.json();
  if (!res.ok)
    throw Error(
      typeof data.detail === "string"
        ? data.detail
        : "Please check the form and try again.",
    );
  return data;
}
export function Icon({ name, size = 18 }) {
  if (LEGACY_ALIAS[name]) return <TTIcon name={LEGACY_ALIAS[name]} size={size} />;
  const paths = {
    back: <path d="M20 12H4m7-7-7 7 7 7" />,
    left: <path d="m14 6-6 6 6 6" />,
    down: <path d="m6 9 6 6 6-6" />,
    check: <path d="m4 12 5 5L20 6" />,
    minus: <path d="M5 12h14" />,
    search: (
      <>
        <circle cx="10.5" cy="10.5" r="6.5" />
        <path d="m16 16 5 5" />
      </>
    ),
    heart: (
      <path d="M20.3 5.9a5 5 0 0 0-7.1 0L12 7l-1.2-1.1a5 5 0 0 0-7.1 7.1L12 21l8.3-8a5 5 0 0 0 0-7.1Z" />
    ),
    bag: (
      <>
        <rect x="4" y="7" width="16" height="14" rx="3" />
        <path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M8 10v8m8-8v8" />
      </>
    ),
    user: (
      <>
        <circle cx="12" cy="8" r="4" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </>
    ),
    calendar: (
      <>
        <rect x="3" y="5" width="18" height="16" rx="3" />
        <path d="M7 3v4m10-4v4M3 10h18m-13 4h2m4 0h2" />
      </>
    ),
    sliders: (
      <>
        <path d="M3 7h6m5 0h7M3 17h11m5 0h2" />
        <circle cx="11" cy="7" r="2" />
        <circle cx="16" cy="17" r="2" />
      </>
    ),
    leaf: (
      <>
        <path d="M4 17C2 7 12 4 21 3c-1 9-3 17-13 16M3 21 16 8" />
      </>
    ),
    wave: (
      <>
        <path d="M2 15c3-1 4-6 8-8 3-2 6-1 7 1-4-1-5 5-1 6 2 1 4 0 6-1M2 19c3 2 5-2 8 0s5-2 8 0h4" />
      </>
    ),
    palace: (
      <>
        <path d="M3 21h18M5 21V9h14v12M3 9l9-6 9 6M8 12v5m8-5v5m-5 4v-5h2v5" />
      </>
    ),
    food: (
      <>
        <path d="M5 3v6a3 3 0 0 0 6 0V3m-3 0v18M19 3c-3 3-4 6-4 10h4m0-10v18" />
      </>
    ),
    craft: (
      <>
        <path d="M5 14 17 3l4 4L9 19 3 21zM14 6l4 4" />
      </>
    ),
    grid: (
      <>
        <rect x="3" y="3" width="7" height="7" rx="2" />
        <rect x="14" y="3" width="7" height="7" rx="2" />
        <rect x="3" y="14" width="7" height="7" rx="2" />
        <rect x="14" y="14" width="7" height="7" rx="2" />
      </>
    ),
    route: (
      <>
        <circle cx="5" cy="6" r="2" />
        <circle cx="19" cy="18" r="2" />
        <path d="M7 6h9a3 3 0 0 1 0 6H8a3 3 0 1 0 0 6h9" />
      </>
    ),
    wallet: (
      <>
        <rect x="3" y="6" width="18" height="14" rx="3" />
        <path d="M5 6V4h12v2m4 5h-5v4h5" />
      </>
    ),
    plane: <path d="m3 10 18-7-7 18-3-8-8-3Zm8 3L21 3" />,
    walk: (
      <>
        <circle cx="14" cy="4" r="2" />
        <path d="m5 13 4-2 3-4 3 5 4 1m-7-5-2 7 5 6m-5-6-5 6" />
      </>
    ),
    car: (
      <>
        <path d="m3 12 3-6h12l3 6v6H3zM3 12h18m-15 6v2m12-2v2m-12-5h2m8 0h2" />
      </>
    ),
    train: (
      <>
        <rect x="5" y="3" width="14" height="15" rx="4" />
        <path d="M5 10h14m-7-7v7m-5 11 3-3m4 0 3 3m-9-7h1m6 0h1" />
      </>
    ),
    spark: (
      <>
        <path d="m12 3 2.2 6.8L21 12l-6.8 2.2L12 21l-2.2-6.8L3 12l6.8-2.2z" />
      </>
    ),
    pin: (
      <>
        <path d="M19 10c0 5-7 11-7 11S5 15 5 10a7 7 0 1 1 14 0Z" />
        <circle cx="12" cy="10" r="2" />
      </>
    ),
    arrow: <path d="M4 12h15m-6-6 6 6-6 6" />,
    diagonal: <path d="M6 18 18 6M6 6h12v12" />,
    plus: <path d="M12 5v14M5 12h14" />,
    map: <path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2V5Zm6-2v15m6-12v15" />,
    people: (
      <>
        <circle cx="10" cy="8" r="3" />
        <path d="M3 20v-2a7 7 0 0 1 14 0v2m-1-15a3 3 0 0 1 0 6m3 3a6 6 0 0 1 2 5" />
      </>
    ),
    clock: (
      <>
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6v6l4 2" />
      </>
    ),
    book: (
      <>
        <path d="M5 3h14v18H5zM8 3v18m3-12h5" />
      </>
    ),
    sun: (
      <>
        <circle cx="12" cy="12" r="4" />
        <path d="M12 1v3m0 16v3M1 12h3m16 0h3M4 4l2 2m12 12 2 2M4 20l2-2M18 6l2-2" />
      </>
    ),
    close: <path d="m6 6 12 12M6 18 18 6" />,
    compass: (
      <>
        <circle cx="12" cy="12" r="10" />
        <path d="m16 7-3 7-6 3 3-7z" />
      </>
    ),
    chevron: <path d="m9 5 7 7-7 7" />,
  };
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.compass}
    </svg>
  );
}
export function Brand() {
  return (
    <span className="brand">
      <svg
        className="brand-symbol"
        width="36"
        height="36"
        viewBox="0 0 40 40"
        aria-hidden="true"
      >
        <rect width="40" height="40" rx="13" fill="#fa743d" />
        <path d="m7 23 23-13-9 23-3-12-11 2Z" fill="#fff8eb" />
        <path d="m18 21 12-11-9 23z" fill="#ffcf9e" />
      </svg>{" "}
      TripTribe
    </span>
  );
}
export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children?.type === "select" ? (
        <span className="tt-select">
          {children}
          <Icon name="down" size={16} />
        </span>
      ) : (
        children
      )}
    </label>
  );
}
export function Modal({ title, close, children }) {
  const ref = React.useRef(null);
  const heading = React.useId();
  React.useEffect(() => {
    const d = ref.current;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <header>
        <h2 id={heading}>{title}</h2>
        <button className="iconbtn" aria-label="Close" onClick={close}>
          <Icon name="close" />
        </button>
      </header>
      {children}
    </dialog>
  );
}
export function readAloud(s) {
  if (!window.speechSynthesis)
    throw Error("Audio is unavailable in this browser.");
  speechSynthesis.cancel();
  const ut = new SpeechSynthesisUtterance(s);
  ut.lang = "en-IN";
  speechSynthesis.speak(ut);
}
export function download(name, text) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "text/plain;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
}
