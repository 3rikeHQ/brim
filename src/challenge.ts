import { createHash, randomBytes } from "node:crypto";

export const CHALLENGE_TTL_MS = 24 * 60 * 60 * 1000;
export const recordName = (origin: string) => `_brim.${new URL(origin).hostname}`;

export const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");

export function createChallenge() {
  const value = `brim-verification=${randomBytes(24).toString("base64url")}`;
  return { value, hash: hashToken(value), expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS) };
}

export const createPublicId = () => `brim_proj_${randomBytes(24).toString("base64url")}`;

export const SECRET_KEY_PREFIX = "brim_sk_";

/** Only the hash is stored, so a secret key can be shown once and never again. */
export function createSecretKey() {
  const value = `${SECRET_KEY_PREFIX}${randomBytes(32).toString("base64url")}`;
  return { value, hash: hashToken(value), hint: value.slice(-4) };
}
