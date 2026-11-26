/**
 * Route and session-cookie helpers shared by the route guard, the
 * BFF proxy (Node), and client components.
 */

/** Cookie names the API may issue: __Host- in production, plain in dev. */
export const SESSION_COOKIE = "__Host-dp_session";
export const SESSION_COOKIE_FALLBACK = "dp_session";
export const OAUTH_TWO_FACTOR_PATH = "/v1/auth/oauth/two-factor";
export const OAUTH_TWO_FACTOR_COOKIES = ["__Host-dp_oauth_2fa", "dp_oauth_2fa"];

/** Paths reachable without a session. Prefixes match with a segment break. */
const PUBLIC_PREFIXES = ["/login", "/register", "/forgot-password", "/reset-password", "/verify-email", "/oauth"];

export function isPublicPath(pathname: string): boolean {
  return PUBLIC_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

/**
 * Sanitises a post-login redirect target. Only same-origin absolute paths
 * qualify: "/x", never "//evil.com" or "/\evil.com" (open redirect).
 * Anything else falls back to the dashboard root.
 */
export function safeNext(value: string | null | undefined): string {
  if (!value) return "/";
  if (!value.startsWith("/") || value.startsWith("//") || /[\\\t\r\n]/.test(value)) return "/";
  return value;
}
