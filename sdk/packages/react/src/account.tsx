import type { ChainId, Connection } from "@usebrim/core";
import { wallets } from "@usebrim/registry";
import { useEffect, useId, useState } from "react";
import { classFor, themeStyle, type Part } from "./appearance.js";
import { useXlmBalance } from "./balance.js";
import { useClientState, useContextValue } from "./context.js";
import { Brand, Head } from "./parts.js";
import { useActiveAccount } from "./provider.js";
import { useStyles } from "./styles.js";
import { Avatar, Icon, shortAddress, WalletImage } from "./ui.js";

const NETWORK: Record<string, string> = {
  "stellar:pubnet": "Mainnet",
  "stellar:testnet": "Testnet",
};
const EXPLORER: Record<string, string> = {
  "stellar:pubnet": "https://stellar.expert/explorer/public/account/",
  "stellar:testnet": "https://stellar.expert/explorer/testnet/account/",
};

export type AccountPanelProps = {
  chainId?: ChainId;
  onClose?: () => void;
  onAddWallet?: () => void;
  titleId?: string;
};

/** The connected account: address, balance, switching and disconnecting. */
export function AccountPanel(props: AccountPanelProps) {
  const { sdk, chains, appearance, open } = useContextValue();
  const chainId = props.chainId ?? chains[0]!;
  const account = useActiveAccount(chainId);
  const { connections } = useClientState(sdk);
  const balance = useXlmBalance(account?.address, chainId, appearance.enableBalance ?? true);
  const [copied, setCopied] = useState(false);
  const ownId = useId();
  const css = (part: Part, base: string) => classFor(appearance, part, base);
  useStyles(appearance.unstyled);
  useEffect(() => setCopied(false), [account?.address]);

  if (!account) return null;
  const nameOf = (connection: Connection) =>
    connection.walletId === "passkey"
      ? "Passkey wallet"
      : (wallets.find((w) => w.id === connection.walletId)?.name ?? connection.walletId);
  const others = connections.flatMap((connection) =>
    (connection.scopes.find((s) => s.chainId === chainId)?.accounts ?? [])
      .filter(
        (id) => !(connection.connectionId === account.connectionId && id === account.accountId),
      )
      .map((accountId) => ({ connection, accountId, address: accountId.split(":").at(-1)! })),
  );
  const current = connections.find((c) => c.connectionId === account.connectionId);

  return (
    <div className={css("panel", "brim-panel")} style={themeStyle(appearance)}>
      <Head
        titleId={props.titleId ?? ownId}
        titleClass={css("title", "brim-title")}
        headerClass={css("header", "brim-header")}
        eyebrow="Connected wallet"
        network={NETWORK[chainId] ?? chainId}
        onClose={props.onClose}
        leading={<Avatar address={account.address} />}
        title={
          <button
            type="button"
            className="brim-address"
            title={account.address}
            onClick={() =>
              void navigator.clipboard.writeText(account.address).then(() => setCopied(true))
            }
            aria-label={copied ? "Address copied" : "Copy address"}
          >
            {shortAddress(account.address)}
            <Icon name={copied ? "check" : "copy"} />
          </button>
        }
      />

      <div className="brim-content">
        {(balance || current) && (
          <div className="brim-account-summary">
            {balance && (
              <div>
                <p className="brim-balance-label">XLM balance</p>
                <p className="brim-balance">{balance}</p>
              </div>
            )}
            {current && (
              <p className="brim-via">
                <WalletImage
                  id={current.walletId}
                  name={nameOf(current)}
                  url={appearance.walletImages?.[current.walletId]}
                />
                Connected with {nameOf(current)}
              </p>
            )}
          </div>
        )}

        {others.length > 0 && (
          <ul className={css("walletList", "brim-list")} aria-label="Switch account">
            {others.map((other) => (
              <li key={`${other.connection.connectionId}:${other.accountId}`}>
                <button
                  type="button"
                  className={css("wallet", "brim-wallet")}
                  onClick={() =>
                    sdk?.client.setActiveAccount(chainId, {
                      connectionId: other.connection.connectionId,
                      accountId: other.accountId,
                    })
                  }
                >
                  <Avatar address={other.address} />
                  <span className="brim-label">
                    <span className="brim-name">{shortAddress(other.address)}</span>
                    <small>Switch to {nameOf(other.connection)}</small>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="brim-actions">
          <a
            className="brim-action"
            href={`${EXPLORER[chainId]}${account.address}`}
            target="_blank"
            rel="noreferrer"
          >
            <Icon name="out" /> View on explorer
          </a>
          <button
            type="button"
            className="brim-action"
            onClick={() => (props.onAddWallet ? props.onAddWallet() : open(chainId))}
          >
            <Icon name="plus" /> Add another wallet
          </button>
          <button
            type="button"
            className="brim-action brim-danger"
            onClick={() => {
              props.onClose?.();
              void sdk?.client.disconnectWallet(account.connectionId);
            }}
          >
            <Icon name="power" /> Disconnect
          </button>
        </div>
        <Brand />
      </div>
    </div>
  );
}
