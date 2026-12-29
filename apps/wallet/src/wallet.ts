import { hash } from "@stellar/stellar-sdk";
import { review, type Review } from "./describe";
import { accountFrom, wordsFrom } from "./keys";
import { create, save, saved, unlock } from "./passkey";
import { parseRequest, WalletError, type Request } from "./request";
import { button, h, screen } from "./ui";

/** Passkeys belong to one address, so the wallet must only ever run on it. */
const HOME = "wallet.getbrim.xyz";

/** Unlocks, hands the account to `use`, and keeps nothing. */
async function withAccount<T>(
  secret: Promise<Uint8Array>,
  use: (account: ReturnType<typeof accountFrom>, words: string) => T,
) {
  const words = wordsFrom(await secret);
  const account = accountFrom(words);
  const known = saved();
  if (known) save({ ...known, address: account.publicKey() });
  return use(account, words);
}

/** Runs what a button started, and shows what stopped it. */
async function attempt(action: () => Promise<void>) {
  const problem = document.getElementById("problem");
  if (problem) problem.textContent = "";
  try {
    await action();
  } catch (error) {
    if (!problem) return;
    const { name, message } = error as Error;
    problem.textContent =
      name === "NotAllowedError" ? "That was closed or took too long. Try again." : message;
  }
}

const problem = () => h("p", { id: "problem", className: "problem", role: "alert" });

/** Create or open a wallet, then carry on with its address. */
function signIn(intro: (Node | string)[], then: (address: string) => void) {
  const known = saved();
  const name = h("input", { placeholder: "A name for your passkey", maxLength: 64 });
  const open = (secret: () => Promise<Uint8Array>) =>
    attempt(async () => then(await withAccount(secret(), (account) => account.publicKey())));
  screen(
    ...intro,
    known
      ? button("Continue with Face ID or fingerprint", () => open(() => unlock(saved())))
      : button("Create a wallet", () => open(() => create(name.value.trim() || "Brim wallet"))),
    !known && name,
    known
      ? button("Use a different passkey", () => open(() => unlock(null)), "plain")
      : button("I already have one", () => open(() => unlock(null)), "plain"),
    known && button("Create another wallet", () => signInFresh(intro, then), "plain"),
    problem(),
  );
}

function signInFresh(intro: (Node | string)[], then: (address: string) => void) {
  localStorage.clear();
  signIn(intro, then);
}

/** The page someone opens directly: their address, test money and backup. */
function home(address: string) {
  const note = h("p", { className: "note" });
  const words = h("ol", { className: "words" });
  screen(
    h("h1", {}, "Your wallet"),
    h("code", {}, address),
    button("Copy address", () => navigator.clipboard.writeText(address)),
    button(
      "Get test XLM",
      async () => {
        const response = await fetch(`https://friendbot.stellar.org?addr=${address}`);
        note.textContent = response.ok
          ? "Test XLM added."
          : "Not added. The wallet may have test XLM already.";
      },
      "plain",
    ),
    note,
    h(
      "p",
      { className: "warn" },
      "Your 24 words open this wallet without your face or fingerprint. Anyone who sees them can take everything. Never send them to anyone, including us.",
    ),
    button(
      "Show my 24 words",
      () =>
        attempt(async () => {
          await withAccount(unlock(saved()), (account, phrase) => {
            if (account.publicKey() !== address) throw new Error("That is another wallet.");
            words.replaceChildren(...phrase.split(" ").map((word) => h("li", {}, word)));
          });
        }),
      "plain",
    ),
    words,
    problem(),
  );
}

const card = (step: Review["steps"][number]) =>
  h(
    "section",
    { className: step.danger ? "card danger" : "card" },
    h("h2", {}, step.title),
    ...step.rows.map(([label, value]) => h("p", {}, h("span", {}, label), h("strong", {}, value))),
    step.danger && h("p", { className: "problem" }, step.danger),
  );

/** A request from an app, shown to the person before anything happens. */
function handle(request: Request, origin: string, reply: (body: object) => void) {
  const site = h("strong", { className: "site" }, origin);
  const refuse = () =>
    reply({ error: { code: "USER_REJECTED", message: "The person did not approve." } });
  const cancel = button("Cancel", refuse, "plain");

  if (request.method === "connect") {
    const share = (address: string) =>
      screen(
        h("h1", {}, "Connect this app?"),
        h("p", {}, site, " will see your wallet address. It cannot move your money."),
        h("code", {}, address),
        button("Connect", () => reply({ result: { address } })),
        cancel,
      );
    return signIn(
      [h("h1", {}, "Connect with Brim"), h("p", {}, site, " asks to connect."), cancel],
      share,
    );
  }

  const approve = (label: string, sign: (account: ReturnType<typeof accountFrom>) => object) =>
    button(label, () =>
      attempt(async () => {
        const result = await withAccount(unlock(saved()), (account) => {
          if (account.publicKey() !== request.address) {
            throw new Error("This passkey opens another wallet. Pick the one you connected with.");
          }
          return sign(account);
        });
        reply({ result });
      }),
    );

  if (request.method === "signMessage") {
    return screen(
      h("h1", {}, "Sign a message?"),
      h("p", {}, site, " asks you to sign this. It does not move money."),
      h("pre", {}, request.message),
      approve("Approve with Face ID or fingerprint", (account) => ({
        // SEP-53: what other Stellar wallets sign for a message.
        signedMessage: btoa(
          String.fromCharCode(...account.sign(hash(`Stellar Signed Message:\n${request.message}`))),
        ),
        signerAddress: account.publicKey(),
      })),
      cancel,
      problem(),
    );
  }

  const shown = review(request.xdr, request.address);
  screen(
    h("h1", {}, "Approve this?"),
    h("p", {}, site, " asks you to sign a testnet transaction."),
    ...shown.steps.map(card),
    h("p", { className: "note" }, `Network fee: up to ${shown.fee}`),
    shown.memo && h("p", { className: "note" }, `Memo: ${shown.memo}`),
    approve("Approve with Face ID or fingerprint", (account) => {
      shown.transaction.sign(account);
      return { signedTxXdr: shown.transaction.toXDR(), signerAddress: account.publicKey() };
    }),
    cancel,
    problem(),
  );
}

/** Opened by an app: wait for its one request. */
function popup(opener: Window) {
  screen(h("p", {}, "Waiting for the app…"));
  let taken = false;
  addEventListener("message", (event) => {
    if (taken || event.source !== opener || event.data?.type !== "request") return;
    taken = true;
    const id = event.data.id;
    let answered = false;
    const reply = (body: object) => {
      if (answered) return;
      answered = true;
      opener.postMessage({ brim: 1, type: "response", id, ...body }, event.origin);
      screen(h("p", {}, "Done. You can close this window."));
    };
    try {
      handle(parseRequest(event.data), event.origin, reply);
    } catch (error) {
      const code = error instanceof WalletError ? error.code : "INVALID_PAYLOAD";
      const { message } = error as Error;
      screen(
        h("h1", {}, "Brim cannot do this"),
        h("p", {}, message),
        button("Close", () => reply({ error: { code, message } })),
      );
    }
  });
  // Says nothing private, so it may go to whoever opened the window.
  opener.postMessage({ brim: 1, type: "ready" }, "*");
}

if (location.hostname !== HOME && location.hostname !== "localhost") {
  screen(h("p", {}, "This wallet only works at ", h("a", { href: `https://${HOME}` }, HOME), "."));
} else if (!window.PublicKeyCredential) {
  screen(h("p", {}, "This browser has no passkeys. Open this page in Chrome or Safari."));
} else if (window.opener) {
  popup(window.opener as Window);
} else {
  signIn(
    [
      h("h1", {}, "Brim wallet"),
      h("p", {}, "A Stellar wallet opened with your face or fingerprint."),
    ],
    home,
  );
}
