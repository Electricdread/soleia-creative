/**
 * A packet's top card normally opens the Soleia Creative Guide. Some clients
 * already know the room (Soleia does their mapping), so the guide is noise and
 * the packet should send them to their creative session instead.
 *
 * Rather than a new column, the packet's existing guide link carries it: when
 * the "Creative Guide URL" holds a creative session link (`/creative/<token>`),
 * the card becomes "Open your creative session". Guide links
 * (`/creative-guide...`) are untouched.
 *
 * Returns the session link to open, or null when the URL is not a session.
 */
export function creativeSessionLink(url?: string | null): string | null {
  const raw = url?.trim();
  if (!raw) return null;
  let path: string;
  try {
    path = new URL(raw, 'https://soleiacreative.app').pathname;
  } catch {
    return null;
  }
  const m = path.match(/^\/creative\/([A-Za-z0-9_-]+)\/?$/);
  if (!m) return null;
  return /^https?:\/\//i.test(raw) ? raw : `https://soleiacreative.app/creative/${m[1]}`;
}
