import { SignJWT, jwtVerify } from "jose";
import { ACCOUNTANT_SESSION_MAX_AGE_SEC } from "@/lib/accountant/constants";

export { verifyAccountantSessionToken } from "@/lib/accountant-cookie";

function secretKey(): Uint8Array | null {
  const raw = process.env.ACCOUNTANT_SESSION_SECRET?.trim();
  if (!raw) return null;
  return new TextEncoder().encode(raw);
}

export async function signAccountantSessionToken(
  accountantAccessId: string,
  sessionVersion: number,
  sid: string
): Promise<string> {
  const key = secretKey();
  if (!key) {
    throw new Error("ACCOUNTANT_SESSION_SECRET is not configured.");
  }
  return new SignJWT({ sv: sessionVersion, sid })
    .setSubject(accountantAccessId)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${ACCOUNTANT_SESSION_MAX_AGE_SEC}s`)
    .sign(key);
}

/** Returns the account id, session version and server-side session id of a valid accountant token. */
export async function readAccountantSessionClaims(
  token: string | null | undefined
): Promise<{ id: string; sessionVersion: number; sid: string } | null> {
  if (!token?.trim()) return null;
  const key = secretKey();
  if (!key) return null;
  try {
    const { payload } = await jwtVerify(token.trim(), key, { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string") return null;
    if (typeof payload.sid !== "string" || !payload.sid) return null;
    const sv = typeof payload.sv === "number" ? payload.sv : 0;
    return { id: payload.sub, sessionVersion: sv, sid: payload.sid };
  } catch {
    return null;
  }
}
