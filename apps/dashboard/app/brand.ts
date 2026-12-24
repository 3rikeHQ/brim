export const BRAND = "Brim";

/* What the code samples show. The SDK repository still uses its old names, so these are the
   planned ones: change them here if the SDK settles on something else. */
export const REACT_PACKAGE = "@brim/react";
export const SDK_PACKAGE = "@brim/sdk";
export const CREATE_CLIENT = "createBrim";
export const HOOK = "useBrim";
export const THEME_PREFIX = "--brim-";

/** Where the SDK reaches the API. Set NEXT_PUBLIC_API_URL when you deploy. */
export const PUBLIC_API_URL =
  process.env.NEXT_PUBLIC_API_URL ??
  (process.env.NODE_ENV === "development" ? "http://127.0.0.1:8787" : `<your ${BRAND} API URL>`);
