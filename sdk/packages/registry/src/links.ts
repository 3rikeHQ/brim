import { ALLOWED_LINK_PREFIXES, type LinkTemplate } from "./schema.js";

export type MobilePlatform = "android" | "ios";

/**
 * The wallet whose in-app browser this is. Varial gives pages no signing provider there, so
 * they connect to it by its link, but its user agent says which app is open.
 */
export function detectWalletBrowser(userAgent: string): string | null {
  return /FreighterMobile\//.test(userAgent) ? "varial" : null;
}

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
