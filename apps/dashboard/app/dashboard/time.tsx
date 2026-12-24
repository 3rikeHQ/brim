"use client";

import { useSyncExternalStore } from "react";

const never = () => () => {};

/**
 * The time zone to format dates in. The server does not know the reader's, so pages render
 * in UTC and change to local time once they are running in the browser.
 */
export const useZone = () =>
  useSyncExternalStore(
    never,
    () => undefined,
    () => "UTC",
  );

export function Time({ at }: { at: string }) {
  const zone = useZone();
  return <time dateTime={at}>{new Date(at).toLocaleString("en-US", { timeZone: zone })}</time>;
}
