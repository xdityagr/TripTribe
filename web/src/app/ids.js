// Ids from a link go into API paths, so each must have the shape the server makes before it is
// used: a crafted link like #join/..%2Fauth%2Fsignout would otherwise send a request somewhere else.
// The server's ids are URL-safe base64 (uid()), and usernames are letters, digits, dots and underscores.

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const USERNAME = /^@?[A-Za-z0-9._]{1,30}$/;
const TAB = /^[a-z]{1,20}$/;
// Route roots whose second part goes into an API path: the shape of that part, and of any after it.
const ROUTE_IDS = { join: [ID], trip: [ID, TAB], post: [ID], story: [ID], user: [USERNAME] };

export const isId = (value) => typeof value === "string" && ID.test(value);

// "trips", id, "action" -> "trips/<id>/action". Throws for an id the server never made.
export function idPath(root, id, ...rest) {
  if (!isId(id)) throw Error("This link isn't right. Check it and try again.");
  return [root, encodeURIComponent(id), ...rest].join("/");
}

// The route a location hash opens: { route, refused }. A link whose id has the wrong shape
// (or that can't be decoded) opens Home, with refused set so the app can say why.
export function routeFromHash(hash) {
  let route;
  try {
    route = decodeURIComponent(String(hash || "").replace(/^#/, "")) || "home";
  } catch {
    return { route: "home", refused: true };
  }
  const [root, id, ...rest] = route.split("/");
  const shapes = ROUTE_IDS[root];
  if (!shapes) return { route, refused: false };
  const parts = [id, ...rest];
  const fits = typeof id === "string" && parts.length <= shapes.length && parts.every((part, i) => shapes[i].test(part));
  return fits ? { route, refused: false } : { route: "home", refused: true };
}
