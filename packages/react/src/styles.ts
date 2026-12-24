import { useEffect } from "react";

/** Follows the page's colour scheme. Set the --rike-* variables to theme it. */
const styles = `
.rike-modal, .rike-panel, .rike-account {
  --_accent: var(--rike-accent, #01c259);
  --_on-accent: var(--rike-accent-text, oklch(from var(--_accent) clamp(0.2, (0.62 - l) * 1000, 1) 0.03 h));
  --_highlight: var(--rike-highlight, #d5ff19);
  --_text: var(--rike-text, light-dark(#0f1a11, #f1f5ee));
  --_bg: color-mix(in srgb, var(--rike-color-mix, transparent) var(--rike-color-mix-strength, 0%),
    var(--rike-background, light-dark(#ffffff, #101711)));
  --_surface: color-mix(in srgb, var(--_text) 6%, var(--_bg));
  --_muted: color-mix(in srgb, var(--_text) 62%, var(--_bg));
  --_line: color-mix(in srgb, var(--_text) 20%, var(--_bg));
  --_link: color-mix(in srgb, var(--_accent) 55%, var(--_text));
  --_r: var(--rike-border-radius-master, 4px);
  --_f: var(--rike-font-size-master, 16px);
  font-family: var(--rike-font-family, inherit);
}
.rike-modal {
  box-sizing: border-box; width: min(22rem, 100vw); max-height: min(44rem, 92dvh); padding: 0; border: 0;
  border-radius: calc(var(--_r) * 7); overflow: auto; background: var(--_bg); color: var(--_text);
  box-shadow: 0 30px 70px -20px rgb(0 0 0 / 0.55); scrollbar-width: thin;
}
.rike-modal[open] { animation: rike-in 200ms ease-out; }
.rike-modal::backdrop { background: rgb(5 14 8 / 0.6); backdrop-filter: blur(3px); }
.rike-panel { box-sizing: border-box; color: var(--_text); background: var(--_bg); font-size: var(--_f); line-height: 1.4; text-align: left; }
.rike-panel * { box-sizing: border-box; }
.rike-panel button, .rike-panel a, .rike-panel summary { font: inherit; color: inherit; cursor: pointer; }
.rike-panel :focus-visible, .rike-account button:focus-visible { outline: 2px solid var(--_link); outline-offset: 2px; }
.rike-svg { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

.rike-header { display: flex; flex-direction: column; align-items: flex-start; gap: 0.5rem; padding: 0.875rem 1.375rem 1.25rem; background: var(--_accent); color: var(--_on-accent); }
.rike-bar { display: flex; justify-content: space-between; align-items: center; width: calc(100% + 0.75rem); margin: 0 -0.375rem; min-height: 2rem; }
.rike-header .rike-back, .rike-header .rike-close { display: flex; align-items: center; gap: 0.25rem; min-height: 2rem; padding: 0 0.375rem; border: 0; border-radius: calc(var(--_r) * 25); background: none; font-size: calc(var(--_f) * 0.8125); font-weight: 600; }
.rike-header .rike-back:hover, .rike-header .rike-close:hover { background: color-mix(in srgb, var(--_on-accent) 12%, transparent); }
.rike-header :focus-visible { outline-color: var(--_on-accent); }
.rike-eyebrow { margin: 0 0 -0.5rem; font-size: calc(var(--_f) * 0.8125); opacity: 0.75; }
.rike-title { margin: 0; font-size: calc(var(--_f) * 1.625); font-weight: 700; line-height: 1.15; letter-spacing: -0.02em; overflow-wrap: anywhere; }
.rike-network { padding: 0.125rem 0.625rem; border-radius: calc(var(--_r) * 25); background: var(--_highlight); color: #0f1a11; font-size: calc(var(--_f) * 0.6875); font-weight: 700; }
.rike-brand { max-width: 8rem; max-height: 2.5rem; }

.rike-content { padding: 0.875rem 1.375rem 1.125rem; min-width: 0; }
.rike-list { list-style: none; margin: 0; padding: 0; display: grid; }
.rike-list li { position: relative; }
.rike-panel .rike-wallet { display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 3.5rem; padding: 0.375rem 0.5rem; border: 0; border-radius: calc(var(--_r) * 4); background: none; text-align: left; text-decoration: none; transition: background-color 120ms; }
.rike-panel .rike-wallet:hover:not(:disabled) { background: var(--_surface); }
.rike-panel .rike-wallet:disabled { cursor: default; opacity: 0.5; }
.rike-wallet:disabled .rike-image { filter: grayscale(1); }
/* The route: a dashed road down the list, with a stop beside each wallet. */
.rike-route .rike-wallet { padding-left: 1.875rem; }
.rike-route li::before { content: ""; position: absolute; left: 0.5625rem; top: 0; bottom: 0; border-left: 2px dashed var(--_line); }
.rike-route li:first-child::before { top: 50%; }
.rike-route li:last-child::before { bottom: 50%; }
.rike-route li::after { content: ""; position: absolute; left: 0.25rem; top: calc(50% - 6px); width: 12px; height: 12px; border-radius: 50%; background: var(--_bg); border: 2px solid var(--_muted); }
.rike-route li[role="status"] { padding: 0.75rem 0 0.75rem 1.875rem; }
.rike-route li:has(.rike-near)::after { border-color: var(--_accent); background: var(--_accent); box-shadow: 0 0 0 4px color-mix(in srgb, var(--_accent) 24%, transparent); }
.rike-route li:has(.rike-wallet:hover:not(:disabled))::after { border-color: var(--_accent); }
.rike-image { display: block; flex: none; width: 2.5rem; height: 2.5rem; border-radius: calc(var(--_r) * 3); object-fit: cover; }
.rike-monogram { display: grid; place-items: center; background: #0f1a11; color: var(--_highlight); font-size: calc(var(--_f) * 1.0625); font-weight: 700; }
.rike-label { display: grid; min-width: 0; line-height: 1.3; }
.rike-name { font-weight: 600; }
.rike-label small { color: var(--_muted); font-size: calc(var(--_f) * 0.75); }
.rike-end { display: flex; align-items: center; gap: 0.375rem; margin-left: auto; color: var(--_muted); }
.rike-tag { color: var(--_link); font-size: calc(var(--_f) * 0.75); font-weight: 700; }
.rike-panel .rike-link { display: inline-block; min-height: 0; padding: 0.25rem 0; border: 0; background: none; color: var(--_link); font-weight: 700; text-decoration: none; }
.rike-panel .rike-link:hover { text-decoration: underline; }
.rike-panel .rike-more { margin: 0.375rem 0 0 1.875rem; font-size: calc(var(--_f) * 0.8125); }
.rike-footer { margin-top: 0.875rem; padding-top: 0.75rem; border-top: 2px dashed var(--_line); color: var(--_muted); font-size: calc(var(--_f) * 0.8125); }
.rike-footer p { margin: 0; }
.rike-footer p + p { margin-top: 0.375rem; font-size: calc(var(--_f) * 0.75); }

.rike-journey { display: flex; align-items: center; gap: 0.625rem; width: 100%; margin: 0.25rem 0; }
.rike-journey .rike-image { width: 3rem; height: 3rem; border-radius: calc(var(--_r) * 3.5); }
.rike-journey .rike-app { display: grid; place-items: center; background: #0f1a11; color: var(--_highlight); font-weight: 700; font-size: calc(var(--_f) * 1.25); text-transform: uppercase; }
.rike-road { position: relative; flex: 1; max-width: 7rem; height: 4px; background: radial-gradient(circle, var(--_on-accent) 2px, transparent 2.5px) 0 50% / 10px 4px repeat-x; }
.rike-moving .rike-road, .rike-waiting .rike-road { animation: rike-drive 600ms linear infinite; }
.rike-waiting .rike-road { animation-duration: 1.6s; }
.rike-broken .rike-road { display: grid; place-items: center; }
.rike-broken .rike-road .rike-svg { width: 1.5rem; height: 1.5rem; padding: 0.25rem; border-radius: 50%; background: #b3261e; color: #fff; }

.rike-body { display: flex; flex-direction: column; align-items: center; gap: 0.75rem; text-align: center; }
.rike-body p { margin: 0; }
.rike-body [role="status"], .rike-body [role="alert"] { font-weight: 600; }
.rike-body small, .rike-hint { color: var(--_muted); font-size: calc(var(--_f) * 0.8125); max-width: 18rem; }
.rike-tear { align-self: stretch; margin: 0 -1.375rem; border-top: 2px dashed var(--_line); position: relative; }
.rike-qr-frame { position: relative; width: min(15rem, 100%); padding: 0.375rem; border-radius: calc(var(--_r) * 5); background: #fff; }
.rike-qr { display: block; width: 100%; height: auto; }
.rike-qr-centre { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; }
.rike-qr-centre .rike-image { width: 2.75rem; height: 2.75rem; outline: 4px solid #fff; }
.rike-body details { width: 100%; }
.rike-body summary { color: var(--_muted); padding: 0.25rem; }
.rike-body details .rike-qr-frame { margin: 0.5rem auto 0; }
.rike-panel .rike-primary, .rike-panel .rike-secondary, .rike-account .rike-button {
  display: flex; align-items: center; justify-content: center; min-height: 3rem; padding: 0 1.25rem;
  border: 0; border-radius: calc(var(--_r) * 25); font-weight: 700; text-decoration: none; cursor: pointer;
}
.rike-panel .rike-primary, .rike-panel .rike-secondary { width: 100%; }
.rike-panel .rike-primary { background: light-dark(#0f1a11, var(--_highlight)); color: light-dark(var(--_highlight), #0f1a11); }
.rike-panel .rike-secondary { background: var(--_surface); }
.rike-panel .rike-primary:hover, .rike-account .rike-button:hover:not(:disabled) { filter: brightness(1.12); }

.rike-avatar { display: block; flex: none; width: 3.5rem; height: 3.5rem; border-radius: 50%; outline: 3px solid var(--_on-accent); }
.rike-panel .rike-address { display: flex; align-items: center; gap: 0.5rem; padding: 0; border: 0; background: none; font: inherit; color: inherit; letter-spacing: inherit; }
.rike-balance { margin: 0.25rem 0 0; font-size: calc(var(--_f) * 1.75); font-weight: 700; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.rike-via { display: flex; align-items: center; gap: 0.5rem; margin: 0.25rem 0 0.75rem; color: var(--_muted); font-size: calc(var(--_f) * 0.8125); }
.rike-via .rike-image { width: 1.25rem; height: 1.25rem; border-radius: calc(var(--_r) * 1.25); font-size: calc(var(--_f) * 0.6875); }
.rike-via .rike-svg { width: 12px; height: 12px; }
.rike-actions { border-top: 2px dashed var(--_line); padding-top: 0.5rem; }
.rike-panel .rike-action { display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 2.875rem; padding: 0 0.5rem; border: 0; border-radius: calc(var(--_r) * 3); background: none; font-weight: 600; text-align: left; text-decoration: none; }
.rike-panel .rike-action:hover { background: var(--_surface); }
.rike-panel .rike-danger { color: light-dark(#b3261e, #ff8a80); }

.rike-account { display: inline-block; font-size: var(--_f); }
.rike-account .rike-button { gap: 0.5rem; background: var(--_accent); color: var(--_on-accent); font: inherit; font-weight: 700; }
.rike-account .rike-button:disabled { opacity: 0.5; cursor: default; }
.rike-account .rike-connected { padding: 0 1rem 0 0.375rem; }
.rike-connected .rike-avatar { width: 2.25rem; height: 2.25rem; outline-width: 2px; }

/* With room to spare, the header stands beside the content. */
@media (min-width: 46rem) and (min-height: 32rem) {
  .rike-modal { width: min(40rem, 96vw); }
  .rike-modal .rike-panel { display: grid; grid-template-columns: 16rem 1fr; min-height: 27rem; }
  .rike-modal .rike-header { padding-bottom: 1.5rem; }
  .rike-modal .rike-content { padding-top: 1.25rem; align-self: center; }
  .rike-modal .rike-header .rike-network { margin-top: auto; }
  .rike-modal .rike-journey { gap: 0.375rem; }
}
@media (max-width: 30rem) {
  .rike-modal { margin: auto auto 0; width: 100vw; max-width: 100vw; border-radius: calc(var(--_r) * 7) calc(var(--_r) * 7) 0 0; }
  .rike-modal[open] { animation: rike-up 240ms ease-out; }
  .rike-modal .rike-content { padding-bottom: calc(1.125rem + env(safe-area-inset-bottom)); }
}
@keyframes rike-drive { to { background-position-x: 10px; } }
@keyframes rike-in { from { opacity: 0; transform: translateY(10px) scale(0.98); } }
@keyframes rike-up { from { transform: translateY(100%); } }
@media (prefers-reduced-motion: reduce) {
  .rike-modal[open], .rike-road { animation: none !important; }
}
`;

const ID = "rike-connect-styles";

/** Added once, at the top of <head>, so your own rules override these. */
export function useStyles(unstyled: boolean | undefined) {
  useEffect(() => {
    if (unstyled || document.getElementById(ID)) return;
    const element = document.createElement("style");
    element.id = ID;
    element.textContent = styles;
    document.head.prepend(element);
  }, [unstyled]);
}
