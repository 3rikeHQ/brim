/** CAIP-2 chain id, such as `stellar:pubnet` or `eip155:8453`. */
export type ChainId = `${string}:${string}`;
/** CAIP-10 account id: chain id, then the chain's own address form. */
export type AccountId = `${string}:${string}:${string}`;

const CHAIN = /^[-a-z0-9]{3,8}:[-_a-zA-Z0-9]{1,32}$/;
const ADDRESS = /^[-.%a-zA-Z0-9]{1,128}$/;

export function isChainId(value: string): value is ChainId {
  return CHAIN.test(value);
}

export const namespaceOf = (chainId: ChainId) => chainId.slice(0, chainId.indexOf(":"));

/** Address case is preserved: it is meaningful on several chains. */
export function toAccountId(chainId: ChainId, address: string): AccountId {
  return `${chainId}:${address}` as AccountId;
}

export function parseAccountId(value: string): { chainId: ChainId; address: string } | null {
  const [namespace, reference, address, ...rest] = value.split(":");
  const chainId = `${namespace}:${reference}`;
  if (!address || rest.length || !isChainId(chainId) || !ADDRESS.test(address)) return null;
  return { chainId, address };
}
