import { createVarialConnector } from "@usebrim/connector-injected";
import { createWalletConnectConnector } from "@usebrim/connector-walletconnect";
import { createClient, parseAccountId, ConnectError, type ChainId } from "@usebrim/core";
import { buildPairingLink, detectMobilePlatform, wallets } from "@usebrim/registry";
import { createBrim, ProjectConfigError } from "@usebrim/sdk";
import { STELLAR_PUBNET, STELLAR_TESTNET, stellarAdapter } from "@usebrim/stellar";
import { Asset, Networks, Operation, rpc, TransactionBuilder } from "@stellar/stellar-sdk";
import QRCode from "qrcode";
import { apiUrl, metadata } from "./api.js";
import { signAndVerify } from "./message.js";

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const walletConnectProjectId: string = import.meta.env.VITE_WALLETCONNECT_PROJECT_ID ?? "";
const platformProjectId: string = import.meta.env.VITE_BRIM_PROJECT_ID ?? "";
const rpcUrl: string = import.meta.env.VITE_RPC_URL || "https://soroban-testnet.stellar.org";
const platform = detectMobilePlatform(navigator.userAgent, navigator.maxTouchPoints);
const chains: ChainId[] = [STELLAR_TESTNET, STELLAR_PUBNET];

/** Without a platform project ID, the connectors are wired up here directly. */
const local = () => {
  const adapters = [stellarAdapter()];
  return createClient({
    chains,
    adapters,
    wallets,
    serializeRemoteRequests: platform !== null,
    connectors: [
      createVarialConnector(),
      ...(walletConnectProjectId
        ? [
            createWalletConnectConnector({
              projectId: walletConnectProjectId,
              adapters,
              metadata: {
                name: "Brim playground",
                description: "Connectivity test",
                url: location.origin,
                icons: [],
              },
            }),
          ]
        : []),
    ],
  });
};

// Only stages and error codes are logged: never URIs, XDR, addresses or signatures.
const log = (message: string) => {
  $("log").textContent =
    `${new Date().toISOString().slice(11, 23)} ${message}\n${$("log").textContent}`;
};
const fail = (error: unknown) =>
  log(
    error instanceof ConnectError || error instanceof ProjectConfigError
      ? `error ${error.code}: ${error.message}`
      : "unexpected error",
  );

let transportStatus: (() => unknown) | null = null;

const managed = async () => {
  try {
    const { client, config, getTransportStatus, subscribeTransportStatus, runDiagnostics } =
      await createBrim({
        projectId: platformProjectId,
        chains: [STELLAR_TESTNET],
        apiUrl,
        metadata,
        walletConnectProjectId: walletConnectProjectId || undefined,
        serializeRemoteRequests: platform !== null,
      });
    transportStatus = getTransportStatus;
    const test = $<HTMLButtonElement>("diagnose");
    test.hidden = false;
    test.onclick = () => void runDiagnostics().then((r) => log(`relay test: ${r.outcome}`), fail);
    subscribeTransportStatus(() => queueMicrotask(render));
    log(`project config ${config.configVersion} loaded`);
    return client;
  } catch (error) {
    fail(error);
    throw error;
  }
};
const client = platformProjectId ? await managed() : local();

const walletSelect = $<HTMLSelectElement>("wallet");
for (const wallet of wallets) walletSelect.add(new Option(wallet.name, wallet.id));
const mobileLink = (walletId: string) =>
  platform ? wallets.find((w) => w.id === walletId)?.mobile[platform] : null;
const short = (address: string) => `${address.slice(0, 5)}…${address.slice(-5)}`;

/** Peer names come from the wallet, so everything is set as text, never as HTML. */
function renderConnections() {
  const { activeAccounts } = client.getState();
  const items = client.getConnections().flatMap((connection) => {
    const rows = connection.scopes.flatMap((scope) =>
      scope.accounts.map((accountId) => {
        const label = document.createElement("label");
        label.className = "row";
        const radio = document.createElement("input");
        radio.type = "radio";
        radio.name = scope.chainId;
        const selected = activeAccounts[scope.chainId];
        radio.checked =
          selected?.connectionId === connection.connectionId && selected.accountId === accountId;
        radio.onchange = () =>
          client.setActiveAccount(scope.chainId, {
            connectionId: connection.connectionId,
            accountId,
          });
        const address = parseAccountId(accountId)!.address;
        label.append(radio, `${scope.chainId} ${short(address)}`);
        return label;
      }),
    );
    const item = document.createElement("li");
    const title = document.createElement("strong");
    title.textContent = `${connection.walletId} via ${connection.transport}`;
    const disconnect = document.createElement("button");
    disconnect.textContent = "Disconnect";
    disconnect.onclick = () =>
      void client.disconnectWallet(connection.connectionId).then(() => log("disconnected"), fail);
    item.append(title, ...rows, disconnect);
    return [item];
  });
  if (!items.length) {
    const empty = document.createElement("li");
    empty.textContent = client.getState().ready ? "None yet." : "Restoring…";
    items.push(empty);
  }
  $("connections").replaceChildren(...items);
}

function render() {
  const { ready, attempt, requests, error, connections } = client.getState();
  const latest = Object.values(requests).at(-1);
  $("state").textContent = JSON.stringify(
    {
      ready,
      platform: platform ?? "desktop",
      mode: platformProjectId ? "project" : "local",
      walletConnect:
        transportStatus?.() ?? (walletConnectProjectId ? "configured" : "no project ID"),
      connections: connections.length,
      attempt: attempt && { status: attempt.status, error: attempt.error?.code },
      request: latest && { status: latest.status, error: latest.error },
      error: error?.code,
    },
    null,
    2,
  );
  renderConnections();
  const signer = messageAccount();
  $<HTMLButtonElement>("message").disabled =
    !signer || !client.getCapabilities(signer).includes("signMessage");
  $<HTMLButtonElement>("sign").disabled = !client.getActiveAccount(STELLAR_TESTNET);

  const signing = latest?.status === "awaiting_wallet" ? latest : null;
  const connection = signing && client.getConnection(signing.connectionId);
  const link = connection?.transport === "walletconnect" && mobileLink(connection.walletId);
  const reopen = $<HTMLAnchorElement>("reopen");
  reopen.hidden = !link;
  if (link) reopen.href = link.open;
}

let pairingUri = "";
function clearPairing() {
  pairingUri = "";
  $("pairing").hidden = true;
  $<HTMLAnchorElement>("open").removeAttribute("href");
}

$("connect").onclick = async () => {
  const walletId = walletSelect.value;
  clearPairing();
  log(`connect ${walletId}`);
  try {
    await client.connectWallet({
      walletId,
      chains: [$<HTMLSelectElement>("chain").value as ChainId],
      onPairingUri: (uri) => {
        pairingUri = uri;
        $("pairing").hidden = false;
        $("guide").textContent = wallets.find((w) => w.id === walletId)?.guide ?? "";
        const open = $<HTMLAnchorElement>("open");
        const template = mobileLink(walletId);
        const href = template && buildPairingLink(template, uri);
        open.hidden = !href;
        // A second, user-initiated tap keeps browser user activation.
        if (href) open.href = href;
        void QRCode.toCanvas($<HTMLCanvasElement>("qr"), uri, { width: 260, margin: 2 });
        log("pairing ready, waiting for wallet");
      },
    });
    clearPairing();
    log("connected");
  } catch (error) {
    fail(error);
    if (client.getState().attempt?.status !== "awaiting_approval") clearPairing();
  }
};
$("cancel").onclick = () => {
  client.cancelConnection();
  clearPairing();
};
$("open").onclick = () => log("launching wallet link");
$("copy").onclick = () => void navigator.clipboard.writeText(pairingUri);

const messageAccount = () =>
  client.getActiveAccount($<HTMLSelectElement>("chain").value as ChainId);
$("chain").onchange = () => render();

$("message").onclick = async () => {
  const target = messageAccount();
  if (!target) return;
  try {
    log("message signature requested");
    const ok = await signAndVerify(client, target);
    log(ok ? "message signed and verified" : "the signature does not match the account");
  } catch (error) {
    fail(error);
  }
};

async function buildPayment(address: string) {
  const account = await new rpc.Server(rpcUrl).getAccount(address);
  return new TransactionBuilder(account, { fee: "100", networkPassphrase: Networks.TESTNET })
    .addOperation(Operation.payment({ destination: address, asset: Asset.native(), amount: "1" }))
    .setTimeout(300)
    .build()
    .toXdr();
}

$("sign").onclick = async () => {
  // Captured now: changing the selection later cannot redirect this request.
  const target = client.getActiveAccount(STELLAR_TESTNET);
  if (!target) return;
  let xdr: string;
  try {
    xdr = await buildPayment(parseAccountId(target.accountId)!.address);
  } catch {
    return log("could not load the account; fund it first at https://friendbot.stellar.org");
  }
  try {
    log("sign requested");
    await client.signTransaction(target, xdr);
    log("signed and verified (not submitted)");
  } catch (error) {
    fail(error);
  }
};

client.subscribe(render);
render();
// Returning from a wallet app: redraw from restored protocol state.
document.addEventListener("visibilitychange", () => {
  if (document.visibilityState === "visible") {
    log("page visible");
    render();
  }
});
client.initialize().then(() => log("initialized"), fail);
