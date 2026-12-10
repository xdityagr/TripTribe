import { lazy } from "react";

// A screen that loads as its own chunk. preload() starts the download early (the App
// does it when the browser is idle) and is safe to call any number of times.
export function lazyScreen(load) {
  let pending = null;
  const once = () => (pending ||= load().catch((e) => {
    pending = null; // a failed download is retried on the next visit
    throw e;
  }));
  const Screen = lazy(once);
  Screen.preload = once;
  return Screen;
}
