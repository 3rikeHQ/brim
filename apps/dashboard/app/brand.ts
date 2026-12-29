export const BRAND = "Brim";

/* What the code samples show. They must match what the SDK repository exports. */
export const REACT_PACKAGE = "@usebrim/react";
export const SDK_PACKAGE = "@usebrim/sdk";
export const CREATE_CLIENT = "createBrim";
export const HOOK = "useBrim";
export const THEME_PREFIX = "--brim-";

/** Where the SDK reaches the API. Set NEXT_PUBLIC_API_URL when you deploy. */
export const PUBLIC_API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8787" : `<your ${BRAND} API URL>`);

export const DOCS = "https://docs.getbrim.xyz";
export const REPO = "https://github.com/3rikeHQ/brim";
