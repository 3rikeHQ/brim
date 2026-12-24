/** Versioned shapes shared by the API, dashboard and SDK. No runtime dependencies. */

export type ApiErrorCode =
  | "INVALID_REQUEST"
  | "UNAUTHENTICATED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "VERIFICATION_FAILED"
  | "INVALID_PROJECT"
  | "ORIGIN_UNVERIFIED"
  | "PROJECT_DISABLED"
  | "UNSUPPORTED_NETWORK"
  | "TRANSPORT_NOT_PROVISIONED"
  | "PROVIDER_UNAVAILABLE"
  | "RATE_LIMITED"
  | "INTERNAL";

export type ApiErrorBody = {
  error: { code: ApiErrorCode; message: string; requestId: string };
};

export type ProjectNetwork = "testnet" | "mainnet";
export type ProjectEnvironment = "development" | "staging" | "production";
export type Role = "owner" | "admin" | "developer" | "viewer";

/** Public upstream identifiers only. The inline SDK option never reaches this API. */
export type WalletConnectDescriptor = {
  enabled: boolean;
  /** The developer's own ID, if saved in the dashboard. Null when disabled. */
  customerProjectId: string | null;
  /** Always null: a managed allocation needs Reown's written authorization. */
  managedBinding: { projectId: string } | null;
};

export type TransportConfig = {
  enabled: boolean;
  walletConnectProjectId: string | null;
  /** Send back with an update. 0 until first saved. */
  revision: number;
  managed: { eligible: false; binding: null };
};

export const DIAGNOSTIC_OUTCOMES = [
  "ok",
  "not_configured",
  "disabled",
  "invalid_project_id",
  "origin_denied",
  "rate_limited",
  "relay_unreachable",
] as const;

/** What a developer's own page observed when it asked to be tested. A report, not proof. */
export type DiagnosticReport = {
  outcome: (typeof DIAGNOSTIC_OUTCOMES)[number];
  source: "inline_customer" | "dashboard_customer" | "managed" | "none";
  configRevision: number;
};

export type DiagnosticRecord = DiagnosticReport & { origin: string; reportedAt: string };

export const ANALYTICS_WALLETS = {
  varial: "Varial",
  lobstr: "LOBSTR",
  xbull: "xBull",
  albedo: "Albedo",
  rabet: "Rabet",
  hana: "Hana",
  klever: "Klever",
  walletconnect: "WalletConnect",
} as const;

export const CONNECTION_OUTCOMES = ["connected", "abandoned", "failed"] as const;

export type ConnectionReport = {
  wallet: keyof typeof ANALYTICS_WALLETS;
  outcome: (typeof CONNECTION_OUTCOMES)[number];
};

export type ConnectionAnalytics = {
  start: string;
  days: 7 | 30;
  walletNames: typeof ANALYTICS_WALLETS;
  counts: (ConnectionReport & { day: string; count: number })[];
};

/** A format check only. It cannot show the ID exists or allows your origin. */
export const isWalletConnectProjectId = (value: unknown): value is string =>
  typeof value === "string" && /^[A-Za-z0-9]{16,64}$/.test(value);

export type SdkConfig = {
  schemaVersion: 1;
  publicId: string;
  configVersion: number;
  ttlSeconds: number;
  environment: ProjectEnvironment;
  app: { name: string; origin: string };
  networks: ProjectNetwork[];
  walletConnect: WalletConnectDescriptor;
  telemetry: { enabled: boolean };
};
