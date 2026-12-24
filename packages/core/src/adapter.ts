import type { ChainId } from "./caip.js";
import type { Operation } from "./types.js";

/** How one operation travels over a remote JSON-RPC transport. */
export type RemoteCodec = {
  method: string;
  encode(payload: unknown): unknown;
  /** Throws INVALID_RESPONSE. Returns the same shape a direct connector returns. */
  decode(response: unknown): unknown;
};

/** Chain rules. Not a transport: one adapter serves direct and remote connectors. */
export interface ChainAdapter {
  readonly namespace: string;
  isChain(chainId: ChainId): boolean;
  isAddress(address: string): boolean;
  readonly remote: Partial<Record<Operation, RemoteCodec>>;
  /** Throws INVALID_PAYLOAD, before any wallet prompt. */
  validatePayload(operation: Operation, payload: unknown, chainId: ChainId): void;
  /** Throws unless the result is what was asked for, signed by `address` on `chainId`. */
  validateResult(args: {
    operation: Operation;
    payload: unknown;
    result: unknown;
    chainId: ChainId;
    address: string;
  }): void;
}
