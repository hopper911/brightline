/**
 * Signs in through the owner login route and returns the session cookie for script requests.
 * Owner sessions are server-side, so tokens can no longer be minted offline from the signing secret.
 */
let cached: string | null = null;

export async function adminLoginCookie(base: string): Promise<string> {
  if (cached) return cached;
  const code = process.env.ADMIN_ACCESS_CODE?.trim();
  if (!code) throw new Error("ADMIN_ACCESS_CODE is required to sign in.");
  const body: Record<string, string> = { code };
  const otp = process.env.ADMIN_MFA_CODE?.trim();
  if (otp) body.otp = otp;
  const res = await fetch(`${base}/api/admin/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const setCookie = res.headers.get("set-cookie") ?? "";
  const match = /(?:^|,\s*)admin_access=([^;]+)/.exec(setCookie);
  if (!res.ok || !match) throw new Error(`Owner sign-in failed (${res.status}).`);
  cached = `admin_access=${match[1]}`;
  return cached;
}
