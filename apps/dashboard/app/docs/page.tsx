import type { Metadata } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import {
  BRAND,
  CREATE_CLIENT,
  HOOK,
  PUBLIC_API_URL,
  REACT_PACKAGE,
  SDK_PACKAGE,
  THEME_PREFIX,
} from "../brand";
import { WALLETS } from "./wallets";
import { Arrow, Code, TopBar } from "../ui";
import { CopyPage } from "./copy-page";
import { DocsNav } from "./nav";
import { Samples } from "./samples";
import "./docs.css";

export const metadata: Metadata = {
  title: "Docs",
  description: `How to add ${BRAND} to a Stellar app: set up, signing, theming, errors and secret keys.`,
};

const GROUPS = [
  [
    "Build",
    [
      ["start", "Quick start"],
      ["account", "Read the account"],
      ["sign", "Sign a transaction"],
      ["theme", "Make it yours"],
      ["own", "Draw your own"],
    ],
  ],
  [
    "Wallets and sites",
    [
      ["wallets", "Wallets"],
      ["phones", "Phone wallets"],
      ["sites", "Your sites"],
    ],
  ],
  [
    "Run it",
    [
      ["errors", "When something fails"],
      ["keys", "Secret keys"],
      ["privacy", "What we see"],
      ["limits", "Not ready yet"],
    ],
  ],
] as const;
type Id = (typeof GROUPS)[number][1][number][0];
const TITLE = Object.fromEntries(
  GROUPS.flatMap(([, sections]): (readonly [Id, string])[] => [...sections]),
) as Record<Id, string>;

function Section({ id, children }: { id: Id; children: ReactNode }) {
  return (
    <section id={id} className="docs-section">
      <h2>
        {TITLE[id]}
        <a className="anchor" href={`#${id}`} aria-label={`Link to ${TITLE[id]}`} />
      </h2>
      {children}
    </section>
  );
}

/** Pairs of a name in code and what it means. */
function Terms({ of }: { of: readonly (readonly [string, ReactNode])[] }) {
  return (
    <dl className="terms">
      {of.map(([name, meaning]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{meaning}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function Docs() {
  return (
    <>
      <TopBar>
        <Link href="/docs" aria-current="page">
          Docs
        </Link>
        <Link href="/dashboard">Dashboard</Link>
      </TopBar>
      <main className="frame docs">
        <DocsNav groups={GROUPS} />
        <article className="page docs-body">
          <header className="docs-head">
            <h1>
              From nothing to <em>connected.</em>
            </h1>
            <p>
              {BRAND} adds wallet connection and transaction signing to a Stellar web app. You bring
              the app, your users bring their wallet, and their keys never leave it.
            </p>
            <p className="docs-note">
              {BRAND} is pre-alpha. The packages are not on npm yet, and the names on this page may
              still change.
            </p>
            <div className="justify-self-start">
              <CopyPage />
            </div>
          </header>

          <Section id="start">
            <ol className="docs-steps">
              <li>
                <b>Create a project.</b> Do it in the <Link href="/dashboard#new">dashboard</Link>.
                Pick the development stage to work on localhost, and copy the project ID.
              </li>
              <li>
                <b>Add your site.</b> For a local app that is an address such as{" "}
                <code>http://localhost:5173</code>. The port matters.
              </li>
              <li>
                <b>Add the code.</b> In React that is one provider, and one button wherever you want
                it. Everything below works without React too.
              </li>
            </ol>
            <Samples
              react={`import { ConnectButton, ConnectProvider } from "${REACT_PACKAGE}";

export function App() {
  return (
    <ConnectProvider
      options={{
        projectId: "your project ID",
        apiUrl: "${PUBLIC_API_URL}",
        chains: ["stellar:testnet"],
      }}
    >
      <ConnectButton />
    </ConnectProvider>
  );
}`}
              javascript={`import { ${CREATE_CLIENT} } from "${SDK_PACKAGE}";

const { client } = await ${CREATE_CLIENT}({
  projectId: "your project ID",
  apiUrl: "${PUBLIC_API_URL}",
  chains: ["stellar:testnet"],
});
await client.initialize(); // in the browser only

button.onclick = () =>
  client.connectWallet({ walletId: "varial", chains: ["stellar:testnet"] });`}
            />
            <p>
              The React button says &ldquo;Connect wallet&rdquo;. Once someone connects, it shows
              their account and opens a popup with the balance, a copy button and a way to
              disconnect. For Mainnet, use <code>stellar:pubnet</code> and allow Mainnet in the
              project.
            </p>
          </Section>

          <Section id="account">
            <p>In React, these hooks work anywhere inside the provider.</p>
            <Samples
              react={`import { ${HOOK}, useActiveAccount, useConnectModal } from "${REACT_PACKAGE}";

const account = useActiveAccount(); // null until someone connects
account?.address;                   // "G..."
account?.chainId;                   // "stellar:testnet"

const { open } = useConnectModal(); // open the popup from your own button
const { status, error } = ${HOOK}(); // "loading", "ready" or "error"`}
              javascript={`const account = client.getActiveAccount("stellar:testnet"); // null until someone connects
account?.address; // "G..."
account?.chainId; // "stellar:testnet"

const stop = client.subscribe(() => {
  // Runs after every change. Read the account again here.
});`}
            />
            <p>
              Connections come back after a reload. Until <code>status</code> is <code>ready</code>,
              or <code>initialize()</code> has finished, do not tell anyone they are signed out.
            </p>
          </Section>

          <Section id="sign">
            <p>
              Build the transaction with the Stellar SDK, then hand over its XDR. {BRAND} asks the
              wallet and gives you the signed version. It does not send it: that stays your step.
            </p>
            <Samples
              react={`const { client } = ${HOOK}();
const account = useActiveAccount();

async function pay(xdr: string) {
  if (!client || !account) return;
  type Signed = { signedTxXdr: string };
  const { signedTxXdr } = await client.signTransaction<Signed>(account, xdr);
  // Nothing is on the network yet. Submit signedTxXdr yourself.
}`}
              javascript={`async function pay(xdr) {
  const account = client.getActiveAccount("stellar:testnet");
  if (!account) return;
  const { signedTxXdr } = await client.signTransaction(account, xdr);
  // Nothing is on the network yet. Submit signedTxXdr yourself.
}`}
            />
            <p>Before you get the result, the SDK checks three things in the browser:</p>
            <ul className="docs-list">
              <li>The transaction is the one you sent, with nothing changed.</li>
              <li>Signatures that were already on it are still there.</li>
              <li>The account you asked for signed it, for the right network.</li>
            </ul>
            <p>If any of them is not true, you get an error and no transaction.</p>
          </Section>

          <Section id="theme">
            <p>
              The popup comes with the React package. Pass <code>appearance</code> to the provider
              to change it.
            </p>
            <Code>{`<ConnectProvider
  options={options}
  appearance={{
    themeMode: "dark", // "light", "dark" or "auto"
    title: "Sign in with your wallet",
    logoUrl: "/logo.svg",
    themeVariables: {
      "${THEME_PREFIX}accent": "#ffc83a",
      "${THEME_PREFIX}font-family": "Inter, sans-serif",
      "${THEME_PREFIX}border-radius-master": "6px",
    },
    featuredWalletIds: ["lobstr", "varial"], // listed first
    walletImages: { lobstr: "/lobstr.png" }, // no logos are included
  }}
>`}</Code>
            <h3>Theme variables</h3>
            <Terms
              of={[
                [`${THEME_PREFIX}accent`, "The header"],
                [
                  `${THEME_PREFIX}accent-text`,
                  "Words on the header. Black or white if you leave it out",
                ],
                [`${THEME_PREFIX}highlight`, "The network label"],
                [`${THEME_PREFIX}background`, "The popup"],
                [`${THEME_PREFIX}text`, "Words in the popup"],
                [`${THEME_PREFIX}color-mix`, "A tint blended into the background"],
                [`${THEME_PREFIX}color-mix-strength`, "How much of the tint, from 0 to 40"],
                [`${THEME_PREFIX}font-family`, "The typeface"],
                [`${THEME_PREFIX}font-size-master`, "The size all text follows, 16px at first"],
                [
                  `${THEME_PREFIX}border-radius-master`,
                  "The size all corners follow, 4px at first",
                ],
                [
                  `${THEME_PREFIX}qr-color`,
                  "The QR code. A dark hex colour, or phones cannot read it",
                ],
              ]}
            />
            <h3>Other options</h3>
            <Terms
              of={[
                ["includeWalletIds", "List only these wallets"],
                ["excludeWalletIds", "Leave these wallets out"],
                ["enableBalance", "Set to false to hide the XLM balance"],
                ["enableWalletGuide", 'Set to false to hide "Get a wallet"'],
                ["termsConditionsUrl", "A link to your terms"],
                ["privacyPolicyUrl", "A link to your privacy policy"],
                ["classNames", "Your own class for each part of the popup"],
                ["unstyled", "Leave out our CSS and write your own"],
              ]}
            />
          </Section>

          <Section id="own">
            <p>
              In React you can place the pieces without a popup: <code>ConnectPanel</code> is the
              wallet list and QR code, and <code>AccountPanel</code> is the connected account. To
              draw every pixel yourself, use what is underneath them.
            </p>
            <Samples
              react={`import { useConnectFlow } from "${REACT_PACKAGE}";

const { wallets, select, step, pairing, error, retry, back } = useConnectFlow();

wallets;     // the list, or null while we look
select("lobstr");
step;        // "select", "connecting", "pairing" or "error"
pairing?.qr; // an image address for the QR code`}
              javascript={`await client.connectWallet({
  walletId: "lobstr",
  chains: ["stellar:testnet"],
  // Called when the wallet is on a phone. Show the address as a QR code.
  onPairingUri: (uri) => showQrCode(uri),
});

client.cancelConnection();    // they closed your popup
await client.disconnectAll(); // they signed out`}
            />
          </Section>

          <Section id="wallets">
            <ul className="docs-table">
              {WALLETS.map((wallet) => (
                <li key={wallet.name}>
                  <b>{wallet.name}</b>
                  <span>{wallet.how}</span>
                  <span>{wallet.note}</span>
                </li>
              ))}
            </ul>
            <p>No wallet has been checked on a real phone yet. Test the ones you care about.</p>
          </Section>

          <Section id="phones">
            <p>
              Browser extensions need nothing extra. QR codes and wallet apps go through
              WalletConnect, and that needs an ID of your own.
            </p>
            <ol className="docs-steps">
              <li>
                Make a free project at{" "}
                <a href="https://dashboard.reown.com" target="_blank" rel="noreferrer">
                  dashboard.reown.com
                </a>{" "}
                and add your site to its allowlist.
              </li>
              <li>
                Save its ID under <b>Phone wallets</b> in your project, or pass it as{" "}
                <code>walletConnectProjectId</code> in <code>options</code>. The one in your code
                wins.
              </li>
              <li>Run a connection test from your page. The result appears in your project.</li>
            </ol>
            <Samples
              react={`const { runDiagnostics } = ${HOOK}();
await runDiagnostics?.();`}
              javascript={`const { client, runDiagnostics } = await ${CREATE_CLIENT}(options);
await runDiagnostics();`}
            />
          </Section>

          <Section id="sites">
            <p>
              A project ID is public, so {BRAND} only answers on the sites you list. Each one is an
              exact address: <code>https://example.com</code> does not include{" "}
              <code>https://www.example.com</code>.
            </p>
            <p>
              Localhost is accepted straight away in a development project, and refused in staging
              and production. A live domain needs one TXT record in its DNS. The dashboard gives you
              the name and the value, which work for 24 hours.
            </p>
          </Section>

          <Section id="errors">
            <p>
              A failed connection or signature throws a <code>ConnectError</code> with a{" "}
              <code>code</code>. The popup explains connection errors for you. These are the ones to
              handle when you sign:
            </p>
            <Terms
              of={[
                ["USER_REJECTED", "They said no in their wallet. Let them try again."],
                [
                  "UNKNOWN_OUTCOME",
                  <>
                    <b>This is not a no.</b> The wallet never answered, and may still have signed.
                    Check the network before you ask again.
                  </>,
                ],
                ["USER_CANCELED", "Your page stopped waiting. The wallet may still answer."],
                ["REQUEST_IN_PROGRESS", "This wallet already has a request open."],
                [
                  "INVALID_RESPONSE",
                  "The answer is not your transaction, signed. The wallet may have changed it.",
                ],
                ["SIGNATURE_VALIDATION_FAILED", "Another account or network signed it."],
                ["INVALID_PAYLOAD", "What you passed is not a transaction in XDR."],
              ]}
            />
            <Code>{`try {
  await client.signTransaction(account, xdr);
} catch (error) {
  const { code } = error as { code?: string };
  if (code === "USER_REJECTED") return;
  if (code === "UNKNOWN_OUTCOME") return checkTheNetwork();
  throw error;
}`}</Code>
            <h3>When the SDK does not start</h3>
            <p>
              <code>{HOOK}().error</code> tells you why, or <code>{CREATE_CLIENT}</code> throws it.
              It is usually one of these.
            </p>
            <Terms
              of={[
                ["INVALID_PROJECT", "The project ID is wrong."],
                ["ORIGIN_UNVERIFIED", "Add this site to your project, or finish its DNS record."],
                ["PROJECT_DISABLED", "Someone disabled the project."],
                ["UNSUPPORTED_NETWORK", "Allow the network in the project settings."],
                ["UNREACHABLE", "The API did not answer. Check apiUrl."],
              ]}
            />
          </Section>

          <Section id="keys">
            <p>
              You do not need a secret key to connect wallets. One is useful when your own server or
              a deploy script should manage a project, for example to add a site for each preview.
              Create it under <b>Secret keys</b> in your project. We show it once.
            </p>
            <Code>{`curl ${PUBLIC_API_URL}/v1/projects/$PROJECT/domains \\
  -H "Authorization: Bearer $BRIM_SECRET_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{"origin": "https://preview.example.com"}'`}</Code>
            <p>
              Here <code>$PROJECT</code> is the ID in your project&rsquo;s dashboard address, not
              the public project ID. The Secret keys page has this command filled in.
            </p>
            <h3>What a key can call</h3>
            <p>
              Every path starts with <code>/v1/projects/$PROJECT</code>.
            </p>
            <Terms
              of={[
                ["GET", "The project and its sites"],
                ["PATCH", "Change name and networks"],
                ["GET /activity", "The last 50 changes"],
                ["POST /domains", "Add a site. A live one answers with its DNS record"],
                ["POST /domains/:id/verify", "Check the DNS record"],
                ["DELETE /domains/:id", "Remove a site"],
                ["GET /transport-config", "Phone wallet settings. PUT changes them"],
                ["GET /transport-config/diagnostics", "Recent connection tests"],
                ["GET /analytics?days=7", "Daily wallet connection outcomes"],
              ]}
            />
            <p>
              A key belongs to one project. It cannot make other keys or disable the project. Keep
              it out of browsers and repositories, and revoke it if it ever leaks: it stops working
              at once.
            </p>
          </Section>

          <Section id="privacy">
            <p>
              {BRAND} never receives your users&rsquo; keys, wallet addresses, transactions,
              signatures or QR codes. Those stay between the page and the wallet.
            </p>
            <p>
              When your page loads the SDK, our API receives your project ID, your site&rsquo;s
              address and, like any web server, the visitor&rsquo;s IP address. Connection tests
              send their result.
            </p>
            <p>
              To collect connection analytics, set <code>analytics: true</code> in{" "}
              <code>{CREATE_CLIENT}</code> or in your React provider options. The Analytics tab
              shows counts by wallet type, outcome, browser device, and approximate country when a
              location database is configured. Add <code>analyticsIpAddresses: true</code> to
              request short-lived IP address retention when the Brim API allows it.
            </p>
            <p>
              Set <code>appearance.enableDiagnosticLogs</code> on the React provider to let users
              review and submit connection logs from the wallet popup. You can also call{" "}
              <code>submitDiagnosticLogs()</code> or upload a JSON export from{" "}
              <code>getDiagnosticLogs()</code> in the project’s <b>SDK logs</b> tab.
            </p>
            <p>
              Two other services are involved. Phone wallets connect through WalletConnect&rsquo;s
              relay. The account popup asks Stellar&rsquo;s public Horizon server for the balance of
              the connected address, unless you set <code>enableBalance</code> to false.
            </p>
          </Section>

          <Section id="limits">
            <ul className="docs-list">
              <li>The packages are not on npm.</li>
              <li>No wallet has been checked on a real phone.</li>
              <li>You can sign transactions, but not messages or Soroban auth entries.</li>
              <li>Only Stellar accounts that start with G. No contract accounts.</li>
              <li>You cannot invite people to a team, or reset a password you have forgotten.</li>
              <li>A disabled project cannot be turned back on.</li>
            </ul>
            <p className="docs-end">
              <Link href="/dashboard#new" className="btn go">
                Create a project <Arrow />
              </Link>
            </p>
          </Section>
        </article>
      </main>
    </>
  );
}
