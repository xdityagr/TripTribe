// GET /api/... without app/api.js, so a newer request can cancel an older one.
// A cancel stays a cancel (AbortError), even when it lands while the answer is being read, and an
// answer that isn't JSON is a busy service: neither may pass for "nothing found".
const BUSY = "The map service is busy. Try again in a moment.";

export async function getJson(path, signal, fetcher = fetch) {
  const res = await fetcher("/api/" + path, { signal });
  let body;
  try {
    body = await res.json();
  } catch (e) {
    if (e?.name === "AbortError" || signal?.aborted) throw e?.name === "AbortError" ? e : Object.assign(Error("Cancelled"), { name: "AbortError" });
    throw Error(BUSY);
  }
  if (!res.ok) throw Error(typeof body?.detail === "string" ? body.detail : BUSY);
  return body;
}
