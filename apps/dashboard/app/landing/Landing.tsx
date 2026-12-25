"use client";

import Lenis from "lenis";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { BRAND, REACT_PACKAGE, REPO, THEME_PREFIX } from "../brand";
import { Arrow, Code, TopBar, Slide } from "../ui";
import { Inspection } from "./Inspection";
import { prefersStill, useSeen, useTravel } from "./motion";
import { Popup, type Look } from "./Popup";
import { Rim } from "./Rim";
import { Halftone, Rings } from "./Water";
import { WALLETS } from "./wallets";
import "./landing.css";

const COLOURS = [
  ["Yellow", "#ffc83a"],
  ["White", "#ffffff"],
  ["Black", "#0a0a0a"],
  ["Green", "#01c259"],
  ["Blue", "#2f6bff"],
] as const;

const setup = `import { ConnectButton, ConnectProvider } from "${REACT_PACKAGE}";

export function App() {
  return (
    <ConnectProvider
      options={{
        projectId: "...", // from your dashboard
        apiUrl: "https://...",
        chains: ["stellar:testnet"],
      }}
    >
      <ConnectButton />
    </ConnectProvider>
  );
}`;

const themed = ({ accent, radius, mode }: Look) => `<ConnectProvider
  options={options}
  appearance={{
    themeMode: "${mode}",
    themeVariables: {
      "${THEME_PREFIX}accent": "${accent}",
      "${THEME_PREFIX}border-radius-master": "${radius}px",
    },
  }}
>`;

/** A headline that fills from the bottom, like a cup, when it comes into view. */
function Fill({ children }: { children: ReactNode }) {
  const [ref, seen] = useSeen<HTMLHeadingElement>();
  return (
    <h2 ref={ref} className="fill" data-full={seen || undefined}>
      <span>{children}</span>
    </h2>
  );
}

/** Beside each wallet, a small cup that fills as you reach it. */
function Wallets() {
  const list = useTravel<HTMLOListElement>((progress, el) => {
    [...el.children].forEach((row, i) =>
      row.toggleAttribute("data-full", progress * WALLETS.length > i + 0.35),
    );
  });
  return (
    <ol ref={list} className="wallets">
      {WALLETS.map((w) => (
        <li key={w.name}>
          <i aria-hidden="true" />
          <b>{w.name}</b>
          <span>
            {w.how}
            {w.note && <small>{w.note}</small>}
          </span>
        </li>
      ))}
    </ol>
  );
}

function Privacy() {
  const [ref, seen] = useSeen<HTMLUListElement>("0px 0px -35% 0px");
  return (
    <div className="ledger">
      <div>
        <h3>What reaches our servers</h3>
        <ul>
          <li>Your project ID</li>
          <li>The address of your site</li>
          <li>A visitor’s IP address, as on any website</li>
          <li>Connection tests you choose to run</li>
        </ul>
      </div>
      <div>
        <h3>What never does</h3>
        <ul ref={ref} className="struck" data-seen={seen || undefined}>
          <li>Keys</li>
          <li>Wallet addresses</li>
          <li>Transactions</li>
          <li>Signatures</li>
          <li>Pairing codes</li>
        </ul>
      </div>
    </div>
  );
}

function Steps() {
  const list = useTravel<HTMLOListElement>((progress, el) =>
    el.style.setProperty("--done", String(progress)),
  );
  return (
    <ol ref={list} className="steps">
      <li>
        <b>Create a project</b>
        <span>You get a project ID. It is public, so it is safe in your frontend.</span>
      </li>
      <li>
        <b>Add your site</b>
        <span>Recommended. It stops other sites using your project ID.</span>
      </li>
      <li>
        <b>Wrap your app</b>
        <span>One provider and one button.</span>
      </li>
      <li>
        <b>Test the connection</b>
        <span>Run a test from your page and read the result in the dashboard.</span>
      </li>
    </ol>
  );
}

export function Landing() {
  const [look, setLook] = useState<Look>({ accent: COLOURS[0][1], radius: 4, mode: "light" });
  const [tone, setTone] = useState("dark");
  const main = useRef<HTMLElement>(null);

  // The whole page, header included, takes the tone of the section in the middle of the screen.
  useEffect(() => {
    const onScroll = () => {
      const middle = innerHeight * 0.55;
      const here = [...(main.current?.children ?? [])]
        .filter((el) => el.getBoundingClientRect().top <= middle)
        .at(-1);
      setTone((here as HTMLElement | undefined)?.dataset.tone ?? "dark");
    };
    onScroll();
    addEventListener("scroll", onScroll, { passive: true });
    const smooth = prefersStill() ? null : new Lenis({ lerp: 0.1, autoRaf: true });
    return () => {
      removeEventListener("scroll", onScroll);
      smooth?.destroy();
    };
  }, []);

  return (
    <div className={`landing ${tone}`}>
      <TopBar solid={false}>
        <a href={REPO}>GitHub</a>
        <Link href="/docs" className="hidden sm:block">
          Docs
        </Link>
        <Link href="/dashboard" className="hidden sm:block">
          Sign in
        </Link>
        <Link href="/dashboard#new" className="btn small go ml-2 !text-accent-ink">
          Create a project
        </Link>
      </TopBar>

      <main ref={main}>
        <section className="hero">
          <div className="hero-words">
            <h1>
              <span>Every Stellar wallet.</span>
              <span>
                <em>One way in.</em>
              </span>
            </h1>
            <p>Open-source wallet connection and signing for Stellar apps.</p>
            <div className="hero-links">
              <Link href="/dashboard#new" className="btn">
                Create a project <Arrow />
              </Link>
              <a href={REPO} className="btn plain">
                View on GitHub
              </a>
              <Link href="/docs" className="btn plain">
                Read the docs
              </Link>
            </div>
          </div>
          <Rim />
        </section>

        <section className="part">
          <div className="split">
            <div className="split-words sticky-words">
              <Fill>
                Seven wallets by name, <em>room for the rest.</em>
              </Fill>
              <p className="body">
                Your users pick the one they have. {BRAND} knows how each one connects.
              </p>
            </div>
            <Wallets />
          </div>
        </section>

        <section className="part" data-tone="light">
          <div className="yours">
            <div className="yours-stage">
              <Halftone color={look.accent} />
              <Popup look={look} />
            </div>
            <div className="grid content-center gap-8">
              <Fill>
                Make it <em>yours.</em>
              </Fill>
              <p className="body">
                Pick a colour and press a wallet. This is a preview, so it does not open yours.
              </p>
              <div className="flex flex-wrap items-center gap-x-8 gap-y-5">
                <div className="flex flex-wrap gap-2.5" role="group" aria-label="Colour">
                  {COLOURS.map(([name, value]) => (
                    <button
                      key={value}
                      className="swatch"
                      style={{ background: value }}
                      aria-label={name}
                      aria-pressed={look.accent === value}
                      onClick={() => setLook({ ...look, accent: value })}
                    />
                  ))}
                  <label className="swatch any" title="Any colour">
                    <input
                      type="color"
                      aria-label="Any colour"
                      value={look.accent}
                      onChange={(e) => setLook({ ...look, accent: e.target.value })}
                    />
                  </label>
                </div>
                <Slide className="seg" role="group" aria-label="Popup theme">
                  {(["light", "dark"] as const).map((mode) => (
                    <button
                      key={mode}
                      aria-pressed={look.mode === mode}
                      onClick={() => setLook({ ...look, mode })}
                    >
                      {mode === "dark" ? "Dark" : "Light"}
                    </button>
                  ))}
                </Slide>
                <label className="flex items-center gap-3 text-sm text-muted">
                  Corners
                  <input
                    type="range"
                    min={0}
                    max={8}
                    value={look.radius}
                    onChange={(e) => setLook({ ...look, radius: Number(e.target.value) })}
                  />
                </label>
              </div>
              <Code label="Copy theme">{themed(look)}</Code>
            </div>
          </div>
        </section>

        <section className="part" data-tone="light">
          <div className="split">
            <div className="split-words">
              <Fill>
                No signature gets through <em>unchecked.</em>
              </Fill>
              <p className="body">
                The SDK checks what a wallet hands back before your app sees it. It never submits a
                transaction for you.
              </p>
            </div>
            <Inspection />
          </div>
        </section>

        <section className="part">
          <Fill>
            What happens in a wallet <em>stays there.</em>
          </Fill>
          <Privacy />
        </section>

        <section className="part">
          <div className="split">
            <div className="grid content-start gap-10">
              <Fill>
                Four steps <em>to set up.</em>
              </Fill>
              <Steps />
            </div>
            <div className="grid content-center gap-4">
              <Code>{setup}</Code>
              <p className="hint">
                {BRAND} is pre-alpha: the packages are not on npm yet, and no wallet has been
                verified on a real phone.
              </p>
            </div>
          </div>
        </section>

        <section className="end" data-tone="gold">
          <Rings />
          <div className="end-words">
            <h2>
              Filled to <em>the brim.</em>
            </h2>
            <p>Ready when your app is.</p>
            <div className="hero-links">
              <Link href="/dashboard#new" className="btn">
                Create a project <Arrow />
              </Link>
              <a href={REPO} className="btn plain">
                View on GitHub
              </a>
              <Link href="/docs" className="btn plain">
                Read the docs
              </Link>
            </div>
          </div>
          <footer>
            <span>{BRAND}. Wallet connection for Stellar apps.</span>
            <nav aria-label="Footer">
              <a href={REPO}>GitHub</a>
              <Link href="/docs">Docs</Link>
              <Link href="/dashboard">Dashboard</Link>
            </nav>
          </footer>
        </section>
      </main>
    </div>
  );
}
