// JSON API helper. GET when body is omitted, POST otherwise. Throws Error(message).
export async function api(path, body) {
  const res = await fetch(
    "/api/" + path,
    body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {},
  );
  let data = null;
  try {
    data = await res.json();
  } catch {}
  if (!res.ok) {
    const err = Error(typeof data?.detail === "string" ? data.detail : "Something went wrong. Please try again.");
    err.status = res.status;
    throw err;
  }
  return data;
}
