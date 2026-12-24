import { useEffect } from "react";

/** Follows the page's colour scheme. Set the --rike-* variables to theme it. */
const styles = `
.rike-modal, .rike-panel, .rike-account {
  --_accent: var(--rike-accent, light-dark(#4b45e5, #7d78ff));
  --_on-accent: var(--rike-accent-text, #fff);
  --_text: var(--rike-text, light-dark(#15151a, #f3f3f6));
  --_bg: color-mix(in srgb, var(--rike-color-mix, transparent) var(--rike-color-mix-strength, 0%),
    var(--rike-background, light-dark(#ffffff, #18181c)));
  --_surface: color-mix(in srgb, var(--_text) 5%, var(--_bg));
  --_hover: color-mix(in srgb, var(--_text) 10%, var(--_bg));
  --_muted: color-mix(in srgb, var(--_text) 62%, var(--_bg));
  --_line: color-mix(in srgb, var(--_text) 10%, var(--_bg));
  --_r: var(--rike-border-radius-master, 4px);
  --_f: var(--rike-font-size-master, 16px);
  font-family: var(--rike-font-family, inherit);
}
.rike-modal {
  box-sizing: border-box; width: min(23rem, 100vw); max-height: min(42rem, 92dvh); padding: 0;
  border: 1px solid var(--_line); border-radius: calc(var(--_r) * 7); overflow: auto;
  background: var(--_bg); color: var(--_text); box-shadow: 0 24px 64px rgb(0 0 0 / 0.28);
}
.rike-modal[open] { animation: rike-in 180ms ease-out; }
.rike-modal::backdrop { background: rgb(8 8 14 / 0.55); backdrop-filter: blur(3px); }
.rike-panel { box-sizing: border-box; padding: 0.75rem 1rem 0.875rem; color: var(--_text); background: var(--_bg); font-size: var(--_f); line-height: 1.4; text-align: left; }
.rike-panel * { box-sizing: border-box; }
.rike-panel button, .rike-panel a, .rike-panel summary { font: inherit; color: inherit; cursor: pointer; }
.rike-panel :focus-visible, .rike-account button:focus-visible { outline: 2px solid var(--_accent); outline-offset: 2px; }
.rike-svg { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.9; stroke-linecap: round; stroke-linejoin: round; }
.rike-header { display: grid; grid-template-columns: 36px 1fr 36px; align-items: center; margin-bottom: 0.75rem; text-align: center; }
.rike-title { margin: 0; font-size: calc(var(--_f) * 1.0625); font-weight: 650; letter-spacing: -0.01em; }
.rike-panel .rike-icon { display: grid; place-items: center; width: 36px; height: 36px; min-height: 0; padding: 0; border: 0; border-radius: calc(var(--_r) * 3); background: none; color: var(--_muted); }
.rike-panel .rike-icon:hover { background: var(--_surface); color: var(--_text); }
.rike-brand { display: block; max-width: 8rem; max-height: 3rem; margin: 0 auto 1rem; }
.rike-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.375rem; }
.rike-panel .rike-wallet {
  display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 3.75rem; padding: 0.5rem 0.75rem 0.5rem 0.5rem;
  border: 0; border-radius: calc(var(--_r) * 4); background: var(--_surface); text-align: left; text-decoration: none;
  transition: background-color 120ms;
}
.rike-panel .rike-wallet:hover:not(:disabled) { background: var(--_hover); }
.rike-panel .rike-wallet:disabled { background: none; box-shadow: inset 0 0 0 1px var(--_line); cursor: default; }
.rike-wallet:disabled .rike-image { filter: grayscale(1); opacity: 0.5; }
.rike-wallet:disabled .rike-name { color: var(--_muted); }
.rike-image { display: block; flex: none; width: 2.75rem; height: 2.75rem; border-radius: calc(var(--_r) * 3); object-fit: cover; }
.rike-monogram { display: grid; place-items: center; background: color-mix(in srgb, var(--_accent) 16%, var(--_bg)); color: var(--_accent); font-size: calc(var(--_f) * 1.125); font-weight: 700; }
.rike-monogram .rike-svg { width: 24px; height: 24px; }
.rike-label { display: grid; min-width: 0; }
.rike-name { font-weight: 600; }
.rike-label small { color: var(--_muted); font-size: calc(var(--_f) * 0.8125); }
.rike-end { display: flex; align-items: center; gap: 0.375rem; margin-left: auto; color: var(--_muted); }
.rike-tag { padding: 0.125rem 0.5rem; border-radius: calc(var(--_r) * 1.5); background: color-mix(in srgb, var(--_accent) 14%, var(--_bg)); color: var(--_accent); font-size: calc(var(--_f) * 0.75); font-weight: 600; }
.rike-body { display: flex; flex-direction: column; align-items: center; gap: 0.625rem; text-align: center; }
.rike-body p { margin: 0; }
.rike-body [role="status"], .rike-body [role="alert"] { font-weight: 600; }
.rike-body small, .rike-hint { color: var(--_muted); font-size: calc(var(--_f) * 0.8125); max-width: 18rem; }
.rike-hero { position: relative; display: grid; place-items: center; width: 6.5rem; height: 6.5rem; margin: 0.75rem 0 0.25rem; }
.rike-hero .rike-image { width: 4.5rem; height: 4.5rem; border-radius: calc(var(--_r) * 5); font-size: calc(var(--_f) * 1.75); }
.rike-waiting::before {
  content: ""; position: absolute; inset: 0; border-radius: calc(var(--_r) * 7); padding: 3px;
  background: conic-gradient(from var(--rike-turn, 0deg), transparent 55%, var(--_accent));
  mask: linear-gradient(#000 0 0) content-box, linear-gradient(#000 0 0); mask-composite: exclude;
  animation: rike-turn 1.4s linear infinite;
}
.rike-failed::before { content: ""; position: absolute; inset: 0; border-radius: calc(var(--_r) * 7); border: 3px solid light-dark(#d33a3a, #ff7b72); }
@property --rike-turn { syntax: "<angle>"; inherits: false; initial-value: 0deg; }
@keyframes rike-turn { to { --rike-turn: 360deg; } }
@keyframes rike-in { from { opacity: 0; transform: translateY(8px) scale(0.98); } }
@keyframes rike-up { from { transform: translateY(100%); } }
.rike-qr-frame { position: relative; width: min(16.5rem, 100%); padding: 0.5rem; border-radius: calc(var(--_r) * 6); background: #fff; }
.rike-qr { display: block; width: 100%; height: auto; }
.rike-qr-centre { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; }
.rike-qr-centre .rike-image { width: 3.25rem; height: 3.25rem; outline: 4px solid #fff; }
.rike-qr-centre .rike-monogram { background: color-mix(in srgb, var(--_accent) 16%, #fff); }
.rike-body details { width: 100%; }
.rike-body summary { color: var(--_muted); padding: 0.25rem; }
.rike-body details .rike-qr-frame { margin: 0.5rem auto 0; }
.rike-panel .rike-primary, .rike-panel .rike-secondary, .rike-account .rike-button {
  display: flex; align-items: center; justify-content: center; min-height: 3rem; padding: 0 1.125rem;
  border: 0; border-radius: calc(var(--_r) * 3.5); font-weight: 600; text-decoration: none; cursor: pointer;
}
.rike-panel .rike-primary, .rike-panel .rike-secondary { width: 100%; }
.rike-panel .rike-primary, .rike-account .rike-button { background: var(--_accent); color: var(--_on-accent); }
.rike-panel .rike-secondary { background: var(--_surface); }
.rike-panel .rike-secondary:hover { background: var(--_hover); }
.rike-panel .rike-primary:hover, .rike-account .rike-button:hover:not(:disabled) { filter: brightness(1.08); }
.rike-panel .rike-link { min-height: 0; padding: 0.25rem; border: 0; background: none; color: var(--_accent); font-weight: 600; text-decoration: none; }
.rike-panel .rike-link:hover { text-decoration: underline; }
.rike-guide { margin: 0.875rem 0 0; text-align: center; color: var(--_muted); font-size: calc(var(--_f) * 0.875); }
.rike-footer { margin-top: 0.875rem; padding-top: 0.625rem; border-top: 1px solid var(--_line); text-align: center; color: var(--_muted); font-size: calc(var(--_f) * 0.75); }
.rike-footer p { margin: 0 0 0.375rem; }
.rike-network::before { content: ""; display: inline-block; width: 6px; height: 6px; margin-right: 0.375rem; border-radius: 50%; background: var(--_accent); vertical-align: middle; }
.rike-account { position: relative; display: inline-block; font-size: var(--_f); }
.rike-account .rike-button { font: inherit; font-weight: 600; }
.rike-account .rike-button:disabled { opacity: 0.5; cursor: default; }
.rike-menu {
  position: absolute; z-index: 10; left: 0; top: calc(100% + 6px); display: grid; min-width: 100%; white-space: nowrap;
  padding: 0.375rem; border: 1px solid var(--_line); border-radius: calc(var(--_r) * 4); background: var(--_bg); color: var(--_text);
  box-shadow: 0 12px 32px rgb(0 0 0 / 0.2);
}
.rike-menu button { min-height: 2.75rem; padding: 0 0.75rem; border: 0; border-radius: calc(var(--_r) * 2.5); background: none; color: inherit; font: inherit; text-align: left; cursor: pointer; }
.rike-menu button:hover { background: var(--_surface); }
@media (max-width: 30rem) {
  .rike-modal { margin: auto auto 0; width: 100vw; max-width: 100vw; border-width: 1px 0 0; border-radius: calc(var(--_r) * 7) calc(var(--_r) * 7) 0 0; }
  .rike-modal[open] { animation: rike-up 220ms ease-out; }
  .rike-modal .rike-panel { padding-bottom: calc(0.875rem + env(safe-area-inset-bottom)); }
}
@media (prefers-reduced-motion: reduce) {
  .rike-modal[open], .rike-waiting::before { animation: none; }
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
