import type { SignClientLike } from "@usebrim/connector-walletconnect";
import { namespaceOf, ConnectError, type ChainAdapter, type ChainId } from "@usebrim/core";
import { passphraseFor, STELLAR_TESTNET } from "@usebrim/stellar";
import { Account, Asset, hash, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";

export function testPayment(source: string, chainId: ChainId = STELLAR_TESTNET, amount = "1") {
  return new TransactionBuilder(new Account(source, "1"), {
    fee: "100",
    networkPassphrase: passphraseFor(chainId),
  })
    .addOperation(Operation.payment({ destination: source, asset: Asset.native(), amount }))
    .setTimeout(300)
    .build()
    .toXdr();
}

export function signXdr(xdr: string, keypair: Keypair, chainId: ChainId = STELLAR_TESTNET) {
  const tx = TransactionBuilder.fromXdr(xdr, passphraseFor(chainId));
  tx.sign(keypair);
  return tx.toXdr();
}

/** What a wallet returns for SEP-53: the base64 signature. */
export function signMessage(message: string, keypair: Keypair) {
  const signature = keypair.sign(hash(Buffer.from(`Stellar Signed Message:\n${message}`)));
  return Buffer.from(signature).toString("base64");
}

export function memoryStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => void data.set(key, value),
    removeItem: (key: string) => void data.delete(key),
  };
}

export type MockPayload = { from: string };

/**
 * A stand-in chain for testing that the core stays chain-agnostic. It is not an EVM
 * or Solana implementation: those adapters do not exist yet.
 */
export function mockAdapter(namespace: string): ChainAdapter {
  return {
    namespace,
    isChain: (chainId) => namespaceOf(chainId) === namespace,
    isAddress: (address) => address.length > 0,
    remote: {
      signTransaction: {
        method: `${namespace}_mockSign`,
        encode: (payload) => payload,
        decode: (response) => response,
      },
    },
    validatePayload(_operation, payload) {
      if (typeof (payload as MockPayload | null)?.from !== "string") {
        throw new ConnectError("INVALID_PAYLOAD", "Not a mock payload");
      }
    },
    validateResult({ result, address }) {
      if ((result as { signedBy?: string } | null)?.signedBy !== address) {
        throw new ConnectError("SIGNATURE_VALIDATION_FAILED", "Wrong signer");
      }
    },
  };
}

export type FakeApproval = {
  accounts: Partial<Record<ChainId, string[]>>;
  /** Defaults to every method in the proposal. */
  methods?: string[];
};

type RequestParams = Parameters<SignClientLike["request"]>[0];

/**
 * Deterministic stand-in for Sign Client and the wallets behind it. It shows how the
 * SDK behaves and says nothing about whether a real wallet works.
 */
export function fakeSignClient() {
  const events = new Map<string, (args: { topic: string }) => void>();
  const keys = new Map<string, Keypair>();
  const approvals: FakeApproval[] = [];
  let sessions: ReturnType<SignClientLike["session"]["getAll"]> = [];
  let count = 0;
  let onRelayerError: (error: unknown) => void = () => {};

  /** Signs like a wallet: Stellar with the source account's key, mocks by echoing it. */
  async function sign({ topic, chainId, request }: RequestParams): Promise<unknown> {
    if (request.method === "stellar_signMessage") {
      const { message } = request.params as { message: string };
      const account = sessions
        .find((s) => s.topic === topic)!
        .namespaces.stellar!.accounts.find((a) => a.startsWith(`${chainId}:`))!;
      return { signature: signMessage(message, keys.get(account.split(":").at(-1)!)!) };
    }
    if (request.method !== "stellar_signXDR") {
      return { signedBy: (request.params as MockPayload).from };
    }
    const { xdr } = request.params as { xdr: string };
    const tx = TransactionBuilder.fromXdr(xdr, passphraseFor(chainId as ChainId));
    const source = "innerTransaction" in tx ? tx.feeSource : tx.source;
    return { signedXDR: signXdr(xdr, keys.get(source)!, chainId as ChainId) };
  }

  const fake = {
    requests: [] as RequestParams[],
    /** Replace to simulate rejection, tampering or a slow wallet. */
    respond: sign as (params: RequestParams) => Promise<unknown>,
    sign,
    stellarAccount() {
      const keypair = Keypair.random();
      keys.set(keypair.publicKey(), keypair);
      return keypair.publicKey();
    },
    /** What the next wallet to be connected will approve. */
    next(approval: FakeApproval) {
      approvals.push(approval);
    },
    relayerError: (error: unknown) => onRelayerError(error),
    topics: () => sessions.map((s) => s.topic),
    emit(event: string, topic: string) {
      events.get(event)?.({ topic });
    },
    client: {
      async connect(proposal) {
        const topic = `topic-${++count}`;
        return {
          uri: `wc:${topic}@2?relay-protocol=irn&symKey=test`,
          approval: async () => {
            const approval = approvals.shift()!;
            const namespaces: Record<string, { accounts: string[]; methods: string[] }> = {};
            for (const [chainId, addresses] of Object.entries(approval.accounts)) {
              const namespace = namespaceOf(chainId as ChainId);
              const entry = (namespaces[namespace] ??= {
                accounts: [],
                methods: approval.methods ?? proposal.optionalNamespaces[namespace]?.methods ?? [],
              });
              entry.accounts.push(...addresses!.map((a) => `${chainId}:${a}`));
            }
            const session = {
              topic,
              expiry: Math.floor(Date.now() / 1000) + 3600,
              peer: { metadata: { name: "Fake Wallet" } },
              namespaces,
            } as unknown as (typeof sessions)[number];
            sessions = [...sessions, session];
            return session;
          },
        };
      },
      async request(params) {
        fake.requests.push(params);
        return fake.respond(params);
      },
      async disconnect({ topic }) {
        sessions = sessions.filter((s) => s.topic !== topic);
      },
      session: { getAll: () => [...sessions] },
      core: {
        relayer: {
          on(_event, listener) {
            onRelayerError = listener;
          },
        },
      },
      on(event, listener) {
        events.set(event, listener);
      },
    } as SignClientLike,
  };
  return fake;
}
