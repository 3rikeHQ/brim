import { createHash, randomBytes } from "node:crypto";

export const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");

export const createPublicId = () => `brim_proj_${randomBytes(24).toString("base64url")}`;

export const SECRET_KEY_PREFIX = "brim_sk_";

/** Only the hash is stored, so a secret key can be shown once and never again. */
export function createSecretKey() {
  const value = `${SECRET_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { value, hash: hashToken(value), hint: value.slice(-4) };
}
