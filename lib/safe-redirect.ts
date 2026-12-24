const SERVER_BASE = "https://brightline.invalid";

/**
 * Same-origin redirect target for `?next=` style parameters, or `fallback`.
 * The candidate is resolved the way a browser would, so backslashes, control
 * characters, and protocol-relative forms cannot leave the site.
 */
export function safeClientRedirectPath(raw: string | null, fallback: string): string {
  const fb = fallback.startsWith("/") ? fallback : `/${fallback}`;
  if (raw == null || !raw.trim()) return fb;
  const s = raw.trim();
  if (/[\\\u0000-\u001f\u007f]/.test(s)) return fb;
  const origin = typeof window === "undefined" ? SERVER_BASE : window.location.origin;
  if (!s.startsWith("/") && !s.startsWith("http://") && !s.startsWith("https://")) return fb;
  if (typeof window === "undefined" && !s.startsWith("/")) return fb;
  try {
    const u = new URL(s, origin);
    if (u.origin !== origin) return fb;
    const path = `${u.pathname}${u.search}${u.hash}`;
    return path.startsWith("/") && !path.startsWith("//") ? path : fb;
  } catch {
    return fb;
  }
}
