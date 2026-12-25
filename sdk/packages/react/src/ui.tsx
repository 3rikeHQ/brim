import { WALLET_LOGOS } from "./logos.js";

const ICONS = {
  back: "M14.5 5.5 8 12l6.5 6.5",
  close: "M6.5 6.5l11 11M17.5 6.5l-11 11",
  next: "M9.5 6 15.5 12l-6 6",
  out: "M8 16 16 8M9 8h7v7",
  scan: "M4 9V6a2 2 0 0 1 2-2h3M15 4h3a2 2 0 0 1 2 2v3M20 15v3a2 2 0 0 1-2 2h-3M9 20H6a2 2 0 0 1-2-2v-3M8 8h3v3H8zM13 13h3v3h-3zM13 8h3M8 13v3",
  copy: "M9 9h10v10H9zM5 15V5h10",
  check: "M5 12.5 10 17.5 19 7",
  plus: "M12 5v14M5 12h14",
  power: "M12 3v8M7 6.5a8 8 0 1 0 10 0",
};

export function Icon({ name }: { name: keyof typeof ICONS }) {
  return (
    <svg className="brim-svg" viewBox="0 0 24 24" aria-hidden="true">
      <path d={ICONS[name]} />
    </svg>
  );
}

/** Your image when given, else the wallet's logo. WalletConnect gets a scan mark. */
export function WalletImage({ id, name, url }: { id: string; name: string; url?: string | null }) {
  const src = url ?? (Object.hasOwn(WALLET_LOGOS, id) ? WALLET_LOGOS[id] : null);
  return src ? (
    <img className="brim-image" src={src} alt="" />
  ) : (
    <span className="brim-image brim-monogram" aria-hidden="true">
      {id === "walletconnect" ? <Icon name="scan" /> : name.charAt(0)}
    </span>
  );
}

/** A colour mark made from the address, so two accounts look different at a glance. */
export function Avatar({ address }: { address: string }) {
  let seed = 0;
  for (const letter of address) seed = (seed * 31 + letter.charCodeAt(0)) % 3600;
  const hue = seed / 10;
  return (
    <span
      className="brim-avatar"
      aria-hidden="true"
      style={{
        background: `conic-gradient(from ${hue}deg, hsl(${hue} 80% 62%), hsl(${hue + 70} 75% 52%), hsl(${hue + 160} 70% 60%), hsl(${hue} 80% 62%))`,
      }}
    />
  );
}

export const shortAddress = (address: string) => `${address.slice(0, 4)}…${address.slice(-4)}`;
