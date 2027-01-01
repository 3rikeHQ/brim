/**
 * MetaMask holds Stellar keys behind its Multichain API. MetaMask's own Stellar package
 * cannot be used: its entry point imports a library it does not install.
 */
const SCOPE = "stellar:pubnet";
const METHODS = ["signTransaction"];

type Api = {
  "stellar:pubnet": {
    methods: {
      signTransaction: (params: {
        xdr: string;
        opts: { address: string; networkPassphrase: string };
      }) => Promise<{ signedTxXdr?: string }>;
    };
    events: [];
  };
};

/** Loaded only when it is looked for, so apps do not carry it up front. */
const load = () => import("@metamask/multichain-api-client");

async function connect() {
  const { getDefaultTransport, getMultichainClient } = await load();
  return getMultichainClient({ transport: getDefaultTransport() }).extendsRpcApi<Api>();
}
type Client = Awaited<ReturnType<typeof connect>>;

let shared: Promise<Client> | undefined;
const client = () => (shared ??= connect());

type Session = Awaited<ReturnType<Client["getSession"]>>;

/** Accounts read as `stellar:pubnet:G…`, the one selected in MetaMask first. */
const accounts = (session: Session) =>
  (session?.sessionScopes[SCOPE]?.accounts ?? []).map((account) => account.split(":")[2]!);

/** Asks the user to let this site use their Stellar account. */
async function allow(address?: string): Promise<string[]> {
  const session = await (
    await client()
  ).createSession({
    optionalScopes: {
      [SCOPE]: {
        accounts: address ? [`${SCOPE}:${address}`] : [],
        methods: METHODS,
        notifications: [],
      },
    },
  });
  return accounts(session);
}

export async function metamaskInstalled(): Promise<boolean> {
  return (await load()).isMetamaskInstalled({ timeout: 500 });
}

export async function metamaskAddress(): Promise<string> {
  const known = accounts(await (await client()).getSession());
  return known[0] ?? (await allow())[0] ?? "";
}

export async function metamaskSign(
  xdr: string,
  { address, passphrase }: { address: string; passphrase: string },
): Promise<string> {
  const metamask = await client();
  // The user can take the permission back from inside MetaMask.
  if (!accounts(await metamask.getSession()).includes(address)) await allow(address);
  const { signedTxXdr } = await metamask.invokeMethod({
    scope: SCOPE,
    request: {
      method: "signTransaction",
      params: { xdr, opts: { address, networkPassphrase: passphrase } },
    },
  });
  if (!signedTxXdr) throw new Error("The wallet returned no signed transaction");
  return signedTxXdr;
}
