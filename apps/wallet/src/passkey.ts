import { PRF_INPUT } from "./keys";

/** What this browser remembers. All public: none of it can sign anything. */
export type Saved = { id: string; address?: string; transports?: AuthenticatorTransport[] };

const KEY = "brim.passkey";
const prf = { eval: { first: PRF_INPUT } };
const random = () => crypto.getRandomValues(new Uint8Array(32));
const toBase64 = (bytes: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(bytes)));
const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0));

export function saved(): Saved | null {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? "null") as Saved | null;
  } catch {
    return null;
  }
}
export const save = (value: Saved) => localStorage.setItem(KEY, JSON.stringify(value));

const NO_PRF = "This device's passkeys cannot make a wallet. Try another browser or device.";

/**
 * Asks for Face ID or a fingerprint and returns the passkey's secret bytes. `known` names the
 * passkey, which some phones need. Without it the device offers whatever it finds.
 */
export async function unlock(known: Saved | null): Promise<Uint8Array> {
  const credential = (await navigator.credentials.get({
    publicKey: {
      challenge: random(),
      rpId: location.hostname,
      userVerification: "required",
      allowCredentials: known
        ? [{ type: "public-key", id: fromBase64(known.id), transports: known.transports }]
        : [],
      extensions: { prf },
    },
  })) as PublicKeyCredential;
  const secret = credential.getClientExtensionResults().prf?.results?.first;
  if (!secret) throw new Error(NO_PRF);
  const id = toBase64(credential.rawId);
  if (saved()?.id !== id) save({ id });
  return new Uint8Array(secret as ArrayBuffer);
}

export async function create(name: string): Promise<Uint8Array> {
  const credential = (await navigator.credentials.create({
    publicKey: {
      challenge: random(),
      rp: { id: location.hostname, name: "Brim" },
      user: { id: random(), name, displayName: name },
      pubKeyCredParams: [-7, -8, -257].map((alg) => ({ type: "public-key" as const, alg })),
      authenticatorSelection: { residentKey: "required", userVerification: "required" },
      extensions: { prf },
    },
  })) as PublicKeyCredential;
  const result = credential.getClientExtensionResults().prf;
  if (result?.enabled === false) throw new Error(NO_PRF);
  const transports = (credential.response as AuthenticatorAttestationResponse).getTransports?.() as
    AuthenticatorTransport[] | undefined;
  save({ id: toBase64(credential.rawId), transports });
  // Some devices only hand over the bytes on a second prompt.
  const first = result?.results?.first;
  return first ? new Uint8Array(first as ArrayBuffer) : unlock(saved());
}
