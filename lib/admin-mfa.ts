import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { getAdminSigningSecret } from "@/lib/admin-session";
import { generateTotpSecret, matchingTotpStep } from "@/lib/business-accounting/totp";

export const RECOVERY_CODE_COUNT = 10;

export class AdminMfaError extends Error {}

/** Login requires a second factor only when this is set and a factor is enrolled. */
export function adminMfaEnforced(): boolean {
  return process.env.ADMIN_MFA_ENFORCED === "1";
}

function encryptionKey(): Buffer {
  const secret = getAdminSigningSecret();
  if (!secret) throw new AdminMfaError("Admin session signing is not configured.");
  return createHash("sha256").update(`admin-mfa-v1:${secret}`).digest();
}

function encryptSecret(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const data = Buffer.concat([cipher.update(secret, "utf8"), cipher.final()]);
  return `enc:v1:${iv.toString("base64url")}:${cipher.getAuthTag().toString("base64url")}:${data.toString("base64url")}`;
}

function decryptSecret(stored: string): string | null {
  const [prefix, version, iv, tag, data] = stored.split(":");
  if (prefix !== "enc" || version !== "v1" || !iv || !tag || !data) return null;
  try {
    const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), Buffer.from(iv, "base64url"));
    decipher.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

function hashRecoveryCode(code: string): string {
  return createHash("sha256").update(`admin-recovery-v1:${code.replace(/[\s-]/g, "").toUpperCase()}`).digest("hex");
}

function newRecoveryCodes(): string[] {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  return Array.from({ length: RECOVERY_CODE_COUNT }, () => {
    const bytes = randomBytes(12);
    const chars = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join("");
    return `${chars.slice(0, 4)}-${chars.slice(4, 8)}-${chars.slice(8, 12)}`;
  });
}

export async function getAdminMfaStatus(): Promise<{ enrolled: boolean; pending: boolean; enforced: boolean; recoveryCodesRemaining: number }> {
  const factor = await prisma.adminMfaFactor.findFirst({ orderBy: { createdAt: "desc" } });
  const codes = Array.isArray(factor?.recoveryCodeHashes) ? factor.recoveryCodeHashes.length : 0;
  return { enrolled: Boolean(factor?.enabledAt), pending: Boolean(factor && !factor.enabledAt), enforced: adminMfaEnforced(), recoveryCodesRemaining: codes };
}

export async function adminMfaRequiredAtLogin(): Promise<boolean> {
  if (!adminMfaEnforced()) return false;
  return (await prisma.adminMfaFactor.count({ where: { enabledAt: { not: null } } })) > 0;
}

/** Starts enrollment. The secret is returned to the owner's browser once and never logged. */
export async function beginAdminMfaEnrollment(): Promise<{ secret: string; uri: string }> {
  if (await prisma.adminMfaFactor.findFirst({ where: { enabledAt: { not: null } } })) {
    throw new AdminMfaError("An authenticator is already enrolled. Disable it before enrolling a new one.");
  }
  const secret = generateTotpSecret();
  await prisma.$transaction([
    prisma.adminMfaFactor.deleteMany({ where: { enabledAt: null } }),
    prisma.adminMfaFactor.create({ data: { secretEncrypted: encryptSecret(secret) } }),
  ]);
  const issuer = encodeURIComponent("BRIGHTLINE Photography Admin");
  return { secret, uri: `otpauth://totp/${issuer}:owner?secret=${secret}&issuer=${issuer}&digits=6&period=30` };
}

/** The pending (unconfirmed) setup key, shown only on the owner security page. */
export async function getPendingAdminMfaSecret(): Promise<string | null> {
  const factor = await prisma.adminMfaFactor.findFirst({ where: { enabledAt: null }, orderBy: { createdAt: "desc" } });
  return factor ? decryptSecret(factor.secretEncrypted) : null;
}

/** Discards an unconfirmed setup key. */
export async function cancelAdminMfaEnrollment(): Promise<void> {
  await prisma.adminMfaFactor.deleteMany({ where: { enabledAt: null } });
}

/** Confirms enrollment with a current code and returns single-use recovery codes. */
export async function confirmAdminMfaEnrollment(code: string): Promise<string[]> {
  const factor = await prisma.adminMfaFactor.findFirst({ where: { enabledAt: null }, orderBy: { createdAt: "desc" } });
  if (!factor) throw new AdminMfaError("Start enrollment first.");
  const secret = decryptSecret(factor.secretEncrypted);
  const step = secret ? matchingTotpStep(secret, code) : null;
  if (step === null) throw new AdminMfaError("That code is not valid. Check the authenticator and try again.");
  const codes = newRecoveryCodes();
  const updated = await prisma.adminMfaFactor.updateMany({
    where: { id: factor.id, enabledAt: null },
    data: { enabledAt: new Date(), lastUsedStep: step, recoveryCodeHashes: codes.map(hashRecoveryCode) },
  });
  if (updated.count !== 1) throw new AdminMfaError("Enrollment changed. Start again.");
  return codes;
}

/**
 * Accepts a current authenticator code once (replay-protected by time step), or
 * consumes a recovery code. Serialized with a row lock.
 */
export async function verifyAdminSecondFactor(input: string): Promise<boolean> {
  const value = input.trim();
  if (!value) return false;
  return prisma.$transaction(async (tx) => {
    const factor = await tx.adminMfaFactor.findFirst({ where: { enabledAt: { not: null } } });
    if (!factor) return false;
    await tx.$queryRaw`SELECT id FROM "AdminMfaFactor" WHERE id = ${factor.id} FOR UPDATE`;
    const locked = await tx.adminMfaFactor.findUniqueOrThrow({ where: { id: factor.id } });
    if (/^\d{6}$/.test(value)) {
      const secret = decryptSecret(locked.secretEncrypted);
      const step = secret ? matchingTotpStep(secret, value) : null;
      if (step === null || (locked.lastUsedStep !== null && step <= locked.lastUsedStep)) return false;
      await tx.adminMfaFactor.update({ where: { id: locked.id }, data: { lastUsedStep: step } });
      return true;
    }
    const hashes = Array.isArray(locked.recoveryCodeHashes) ? (locked.recoveryCodeHashes as string[]) : [];
    const hash = hashRecoveryCode(value);
    if (!hashes.includes(hash)) return false;
    await tx.adminMfaFactor.update({ where: { id: locked.id }, data: { recoveryCodeHashes: hashes.filter((h) => h !== hash) } });
    return true;
  });
}

export async function disableAdminMfa(code: string): Promise<void> {
  if (!(await verifyAdminSecondFactor(code))) throw new AdminMfaError("Enter a current authenticator code or a recovery code.");
  await prisma.adminMfaFactor.deleteMany({});
}

export async function regenerateAdminRecoveryCodes(code: string): Promise<string[]> {
  if (!(await verifyAdminSecondFactor(code))) throw new AdminMfaError("Enter a current authenticator code or a recovery code.");
  const codes = newRecoveryCodes();
  await prisma.adminMfaFactor.updateMany({ where: { enabledAt: { not: null } }, data: { recoveryCodeHashes: codes.map(hashRecoveryCode) } });
  return codes;
}
