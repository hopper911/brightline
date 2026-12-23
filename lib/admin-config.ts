/** Minimum owner access code length outside local development. */
export const MIN_DEPLOYED_ADMIN_CODE_LENGTH = 12;

/** The configured owner access code. There is no built-in default. */
export function getAdminAccessCode() {
  const code = process.env.ADMIN_ACCESS_CODE?.trim();
  return code ? code : null;
}

