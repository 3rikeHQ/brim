// A stand-in for an app, to try the popup. It goes before mainnet.
import {
  Horizon,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  BASE_FEE,
} from "@stellar/stellar-sdk";
import { button, h, screen } from "./ui";

const horizon = new Horizon.Server("https://horizon-testnet.stellar.org");
const log = h("pre", {});
const say = (text: string) => (log.textContent += `${text}\n`);
let address = "";

/** Opens the wallet and returns its answer. The SDK will do this for apps. */
function ask(request: object): Promise<Record<string, string>> {
  const popup = window.open("/", "brim-wallet", "popup,width=420,height=720");
  if (!popup) return Promise.reject(new Error("The browser blocked the wallet window."));
  const id = crypto.randomUUID();
  return new Promise((resolve, reject) => {
    const closed = setInterval(() => popup.closed && done(() => reject(new Error("Closed."))), 500);
    function done(finish: () => void) {
      clearInterval(closed);
      removeEventListener("message", listen);
      finish();
    }
    function listen(event: MessageEvent) {
      if (event.source !== popup || event.origin !== location.origin) return;
      if (event.data?.type === "ready") {
        popup!.postMessage(
          { brim: 1, type: "request", id, network: "testnet", ...request },
          location.origin,
        );
      }
      if (event.data?.type !== "response" || event.data.id !== id) return;
      done(() => {
        // The test run keeps the window, to hold its stand-in passkey.
        if (!location.search.includes("keep")) popup!.close();
        const { error, result } = event.data;
        return error ? reject(new Error(`${error.code}: ${error.message}`)) : resolve(result);
      });
    }
    addEventListener("message", listen);
  });
}

async function attempt(action: () => Promise<void>) {
  try {
    await action();
  } catch (error) {
    say(`✗ ${(error as Error).message}`);
  }
}

const connect = () =>
  attempt(async () => {
    address = (await ask({ method: "connect" })).address!;
    say(`✓ Connected ${address}`);
  });

const pay = () =>
  attempt(async () => {
    if (!address) throw new Error("Connect first.");
    const account = await horizon.loadAccount(address).catch(() => {
      throw new Error("This wallet is empty. Open the wallet page and tap Get test XLM.");
    });
    const transaction = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(
        Operation.createAccount({
          destination: Keypair.random().publicKey(),
          startingBalance: "2",
        }),
      )
      .setTimeout(180)
      .build();
    const { signedTxXdr } = await ask({
      method: "signTransaction",
      address,
      xdr: transaction.toXDR(),
    });
    const signed = TransactionBuilder.fromXDR(signedTxXdr!, Networks.TESTNET);
    say(`✓ Sent. ${(await horizon.submitTransaction(signed)).hash}`);
  });

const message = () =>
  attempt(async () => {
    if (!address) throw new Error("Connect first.");
    const { signedMessage } = await ask({
      method: "signMessage",
      address,
      message: "Hello from a test app",
    });
    say(`✓ Message signed: ${signedMessage!.slice(0, 24)}…`);
  });

screen(
  h("h1", {}, "Test app"),
  button("1. Connect with Brim", connect),
  button("2. Pay 2 test XLM", pay, "plain"),
  button("3. Sign a message", message, "plain"),
  h("a", { href: "/", target: "_blank", rel: "noopener" }, "Open my wallet page"),
  log,
);
