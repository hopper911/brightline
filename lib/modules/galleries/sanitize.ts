/** Strip tags and limit length for client-submitted feedback. */
export function sanitizeClientText(raw: unknown, max = 2000): string | null {
  if (typeof raw !== "string") return null;
  const stripped = raw
    .replace(/<[^>]*>/g, "")
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "")
    .trim();
  if (!stripped) return null;
  return stripped.slice(0, max);
}

export function generateAccessCode(): string {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let out = "";
  for (let i = 0; i < 8; i++) {
    out += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return out;
}
