import { createHash, randomBytes } from "node:crypto";

export const CHALLENGE_TTL_MS = 24 * 60 * 60 * 1000;
export const recordName = (origin: string) => `_3rike-connect.${new URL(origin).hostname}`;

export const hashToken = (value: string) => createHash("sha256").update(value).digest("hex");

export function createChallenge() {
  const value = `3rike-connect-verification=${randomBytes(24).toString("base64url")}`;
  return { value, hash: hashToken(value), expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS) };
}

export const createPublicId = () => `3rc_proj_${randomBytes(24).toString("base64url")}`;
