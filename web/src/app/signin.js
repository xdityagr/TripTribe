// Guests can look around, but posting, asking to join, reporting and liking need an account. When
// the server says so (401), the toast carries a Sign in button to the welcome screen.

// { label, onPress } for notify(); `before` runs first, to close a sheet that's open.
export const signInAction = (go, before) => ({
  label: "Sign in",
  onPress: () => {
    before?.();
    go("welcome");
  },
});

// notify(...failure(e, go)): the server's message, with Sign in when it asked for an account.
// `fallback` replaces the message for any other failure.
export function failure(e, go, fallback) {
  if (e?.status === 401) return [e.message, signInAction(go)];
  return [fallback ?? e?.message, undefined];
}
