import type { DiagnosticRecord } from "@3rike-connect/contracts";

/** What it takes to be ready. The project list and the Set up page count the same way. */
export const stepsOf = (hasSite: boolean, lastTest?: DiagnosticRecord["outcome"] | null) => [
  { id: "id", name: "Project ID", done: true },
  { id: "site", name: "Your site", done: hasSite },
  // A test is the first thing we ever hear from the code itself.
  { id: "code", name: "Your code", done: !!lastTest },
  { id: "phones", name: "Phone wallets", done: lastTest === "ok" },
];
