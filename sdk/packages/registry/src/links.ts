import { ALLOWED_LINK_PREFIXES, type LinkTemplate } from "./schema.js";

export type MobilePlatform = "android" | "ios";

export function detectMobilePlatform(userAgent: string, maxTouchPoints = 0): MobilePlatform | null {
  if (/android/i.test(userAgent)) return "android";
  if (/iphone|ipad|ipod/i.test(userAgent)) return "ios";
  // iPadOS Safari identifies itself as a Mac.
  if (/macintosh/i.test(userAgent) && maxTouchPoints > 1) return "ios";
  return null;
}

export function buildPairingLink(template: LinkTemplate, wcUri: string): string | null {
  if (!wcUri.startsWith("wc:")) return null;
  if (!ALLOWED_LINK_PREFIXES.some((prefix) => template.pair.startsWith(prefix))) return null;
  const parts = template.pair.split("{uri}");
  return parts.length === 2 ? parts.join(encodeURIComponent(wcUri)) : null;
}
