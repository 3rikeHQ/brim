import { useEffect } from "react";

/** Follows the page's colour scheme. Set the --brim-* variables to theme it. */
const styles = `
.brim-modal, .brim-panel, .brim-account {
  --_accent: var(--brim-accent, #ffc83a);
  --_on-accent: var(--brim-accent-text, oklch(from var(--_accent) clamp(0.2, (0.62 - l) * 1000, 1) 0.03 h));
  --_highlight: var(--brim-highlight, var(--_on-accent));
  --_on-highlight: oklch(from var(--_highlight) clamp(0.2, (0.62 - l) * 1000, 1) 0 h);
  --_text: var(--brim-text, light-dark(#0a0a0a, #f7f7f5));
  --_bg: color-mix(in srgb, var(--brim-color-mix, transparent) var(--brim-color-mix-strength, 0%),
    var(--brim-background, light-dark(#ffffff, #131313)));
  --_surface: var(--brim-surface, color-mix(in srgb, var(--_text) 8%, var(--_bg)));
  --_muted: color-mix(in srgb, var(--_text) 62%, var(--_bg));
  --_line: var(--brim-border, color-mix(in srgb, var(--_text) 14%, var(--_bg)));
  --_link: color-mix(in srgb, var(--_text) 76%, var(--_accent));
  --_r: var(--brim-border-radius-master, 4px);
  --_f: var(--brim-font-size-master, 16px);
  font-family: var(--brim-font-family, Geist, ui-sans-serif, system-ui, sans-serif);
}
.brim-modal {
  /* Said out loud: CSS resets such as Tailwind's zero every margin, which pins a dialog
     to the top-left corner. */
  position: fixed; inset: 0; margin: auto; height: fit-content;
  box-sizing: border-box; width: min(24rem, calc(100vw - 2rem)); max-height: min(46rem, 92dvh); padding: 0;
  border: 1px solid var(--_line); overscroll-behavior: contain;
  border-radius: calc(var(--_r) * 7); overflow: auto; background: var(--_bg); color: var(--_text);
  box-shadow: 0 36px 88px -30px rgb(0 0 0 / 0.6); scrollbar-width: thin;
}
.brim-modal[open] { animation: brim-in 200ms ease-out; }
.brim-modal::backdrop { background: rgb(10 10 10 / 0.64); backdrop-filter: blur(4px); }
.brim-panel { box-sizing: border-box; color: var(--_text); background: var(--_bg); font-size: var(--_f); line-height: 1.4; text-align: left; }
.brim-panel * { box-sizing: border-box; }
.brim-panel button, .brim-panel a, .brim-panel summary { font: inherit; color: inherit; cursor: pointer; }
.brim-panel :focus-visible, .brim-account button:focus-visible { outline: 2px solid var(--brim-outline, var(--_link)); outline-offset: 2px; }
.brim-svg { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }

.brim-header { display: grid; gap: 1rem; padding: 0.875rem 1.25rem 1.25rem; background: var(--_accent); color: var(--_on-accent); }
.brim-bar { display: flex; align-items: center; gap: 0.375rem; min-height: 2.5rem; }
.brim-header .brim-back, .brim-header .brim-close { display: flex; align-items: center; justify-content: center; gap: 0.25rem; min-height: 2.5rem; padding: 0 0.5rem; border: 0; border-radius: calc(var(--_r) * 25); background: none; font-size: calc(var(--_f) * 0.8125); font-weight: 600; }
.brim-header .brim-back { margin-inline-start: -0.5rem; margin-inline-end: auto; text-align: start; }
.brim-header .brim-close { flex: none; width: 2.5rem; margin-inline-start: auto; margin-inline-end: -0.375rem; }
.brim-bar:has(.brim-back) .brim-close { margin-inline-start: 0; }
.brim-header .brim-back:hover, .brim-header .brim-close:hover { background: color-mix(in srgb, var(--_on-accent) 12%, transparent); }
.brim-header :focus-visible { outline-color: var(--_on-accent); }
.brim-heading { display: flex; align-items: center; gap: 0.875rem; min-width: 0; }
.brim-heading-copy { display: grid; gap: 0.125rem; min-width: 0; }
.brim-eyebrow { margin: 0; font-size: calc(var(--_f) * 0.8125); opacity: 0.82; }
.brim-title { margin: 0; font-size: calc(var(--_f) * 1.625); font-weight: 650; line-height: 1.15; letter-spacing: -0.045em; overflow-wrap: anywhere; }
.brim-network { padding: 0.25rem 0.625rem; border-radius: calc(var(--_r) * 25); background: var(--_highlight); color: var(--_on-highlight); font-size: calc(var(--_f) * 0.6875); font-weight: 650; text-align: center; }

.brim-content { padding: 0.75rem 0.875rem 1rem; min-width: 0; }
.brim-panel .brim-search { width: 100%; margin-bottom: 0.5rem; padding: 0.625rem 0.75rem; border: 1px solid var(--_line); border-radius: calc(var(--_r) * 4); background: var(--_surface); color: var(--_text); font: inherit; font-size: max(16px, var(--_f)); }
.brim-list { list-style: none; margin: 0; padding: 0; display: grid; }
.brim-list li { position: relative; }
.brim-panel .brim-wallet { display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 3.375rem; padding: 0.375rem 0.5rem; border: 0; border-radius: calc(var(--_r) * 4); background: none; text-align: start; text-decoration: none; transition: background-color 120ms; }
.brim-panel .brim-wallet:hover:not(:disabled) { background: var(--_surface); }
.brim-panel .brim-near { background: color-mix(in srgb, var(--_accent) 9%, var(--_bg)); }
.brim-panel .brim-wallet:disabled { cursor: default; opacity: 0.5; }
.brim-wallet:disabled .brim-image { filter: grayscale(1); }
.brim-list li[role="status"] { padding: 0.75rem 0.5rem; color: var(--_muted); font-size: calc(var(--_f) * 0.875); }
.brim-image { display: block; flex: none; width: 2.25rem; height: 2.25rem; border-radius: calc(var(--_r) * 3); object-fit: cover; }
.brim-monogram { display: grid; place-items: center; background: var(--_surface); color: var(--_text); font-size: calc(var(--_f) * 1.0625); font-weight: 630; }
.brim-label { display: grid; min-width: 0; line-height: 1.3; }
.brim-name { font-weight: 620; overflow-wrap: anywhere; }
.brim-label small { color: var(--_muted); font-size: calc(var(--_f) * 0.75); }
.brim-end { display: flex; align-items: center; gap: 0.25rem; margin-inline-start: auto; color: var(--_muted); }
.brim-end .brim-svg { width: 1rem; height: 1rem; }
.brim-grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0.25rem; }
.brim-grid li { display: grid; }
.brim-grid li[role="status"] { grid-column: 1 / -1; }
.brim-panel .brim-grid .brim-wallet { flex-direction: column; justify-content: flex-start; gap: 0.5rem; height: 100%; padding: 0.75rem 0.25rem 0.625rem; text-align: center; }
.brim-grid .brim-image { width: 3.5rem; height: 3.5rem; border-radius: calc(var(--_r) * 4); }
.brim-grid .brim-label { justify-items: center; max-width: 100%; }
.brim-grid .brim-name { font-size: calc(var(--_f) * 0.8125); }
.brim-grid .brim-end { margin: 0; }
.brim-grid .brim-end .brim-svg { display: none; }
.brim-tag { padding: 0.125rem 0.375rem; border-radius: calc(var(--_r) * 25); background: var(--_surface); color: var(--_text); font-size: calc(var(--_f) * 0.6875); font-weight: 650; }
.brim-panel .brim-link { display: inline-block; min-height: 0; padding: 0.25rem 0; border: 0; background: none; color: var(--_link); font-weight: 700; text-decoration: none; }
.brim-panel .brim-link:hover { text-decoration: underline; }
.brim-panel .brim-more { margin: 0.375rem 0.5rem 0; font-size: calc(var(--_f) * 0.8125); }
.brim-footer { display: grid; gap: 0.375rem; margin-top: 0.75rem; padding: 0.625rem 0.5rem 0; border-top: 1px solid var(--_line); color: var(--_muted); font-size: calc(var(--_f) * 0.8125); }
.brim-footer p { margin: 0; }
.brim-panel .brim-brand { display: flex; align-items: center; justify-content: center; gap: 0.3125rem; width: fit-content; margin: 0.75rem auto 0; padding: 0.125rem 0.375rem; color: var(--_muted); font-size: calc(var(--_f) * 0.75); text-decoration: none; }
.brim-panel .brim-brand strong { color: var(--_text); }
.brim-footer p + p { margin-top: 0.375rem; font-size: calc(var(--_f) * 0.75); }
.brim-logs summary { cursor: pointer; color: var(--_link); font-weight: 700; }
.brim-logs p { margin-top: 0.375rem; }
.brim-logs ul { margin: 0.375rem 0; padding-left: 1.125rem; max-height: 6rem; overflow: auto; overflow-wrap: anywhere; }
.brim-logs button:disabled { opacity: 0.55; }

.brim-journey { display: flex; align-items: center; gap: 0.625rem; width: 100%; margin: 0.25rem 0; }
.brim-journey .brim-image { width: 3rem; height: 3rem; border-radius: calc(var(--_r) * 3.5); }
.brim-journey .brim-app { display: grid; place-items: center; background: var(--_on-accent); color: var(--_accent); font-weight: 700; font-size: calc(var(--_f) * 1.25); text-transform: uppercase; }
.brim-journey .brim-brand { object-fit: contain; }
.brim-destination { display: grid; place-items: center; border: 2px dashed color-mix(in srgb, var(--_on-accent) 45%, transparent); font-weight: 700; }
.brim-road { position: relative; flex: 1; max-width: 7rem; height: 4px; background: radial-gradient(circle, var(--_on-accent) 2px, transparent 2.5px) 0 50% / 10px 4px repeat-x; }
.brim-moving .brim-road, .brim-waiting .brim-road { animation: brim-drive 600ms linear infinite; }
.brim-waiting .brim-road { animation-duration: 1.6s; }
.brim-broken .brim-road { display: grid; place-items: center; }
.brim-broken .brim-road .brim-svg { width: 1.5rem; height: 1.5rem; padding: 0.25rem; border-radius: 50%; background: #b3261e; color: #fff; }

.brim-body { display: flex; flex-direction: column; align-items: center; gap: 0.75rem; text-align: center; }
.brim-body p { margin: 0; }
.brim-body [role="status"], .brim-body [role="alert"] { font-weight: 600; }
.brim-body small, .brim-hint { color: var(--_muted); font-size: calc(var(--_f) * 0.8125); max-width: 18rem; }
.brim-qr-frame { position: relative; width: min(15rem, 100%); padding: 0.375rem; border-radius: calc(var(--_r) * 5); background: #fff; }
.brim-qr { display: block; width: 100%; height: auto; }
.brim-qr-centre { position: absolute; inset: 0; display: grid; place-items: center; pointer-events: none; }
.brim-qr-centre .brim-image { width: 2.75rem; height: 2.75rem; outline: 4px solid #fff; }
.brim-body details { width: 100%; }
.brim-body summary { color: var(--_muted); padding: 0.25rem; }
.brim-body details .brim-qr-frame { margin: 0.5rem auto 0; }
.brim-panel .brim-primary, .brim-panel .brim-secondary, .brim-account .brim-button {
  display: flex; align-items: center; justify-content: center; min-height: 3rem; padding: 0 1.25rem;
  border: 0; border-radius: calc(var(--_r) * 25); font-weight: 700; text-decoration: none; cursor: pointer;
}
.brim-panel .brim-primary, .brim-panel .brim-secondary { width: 100%; }
.brim-panel .brim-primary { background: light-dark(var(--_text), var(--_accent)); color: light-dark(var(--_bg), var(--_on-accent)); }
.brim-panel .brim-secondary { background: var(--_surface); }
.brim-panel .brim-primary:hover, .brim-account .brim-button:hover:not(:disabled) { filter: brightness(1.12); }

.brim-avatar { display: block; flex: none; width: 3.5rem; height: 3.5rem; border-radius: 50%; outline: 3px solid var(--_on-accent); }
.brim-panel .brim-address { display: flex; align-items: center; gap: 0.5rem; padding: 0; border: 0; background: none; font: inherit; color: inherit; letter-spacing: inherit; }
.brim-account-summary { display: grid; gap: 0.625rem; padding: 0.25rem 0.5rem 0.75rem; }
.brim-balance-label { margin: 0; color: var(--_muted); font-size: calc(var(--_f) * 0.75); }
.brim-balance { margin: 0; font-size: calc(var(--_f) * 1.5); font-weight: 650; letter-spacing: -0.02em; font-variant-numeric: tabular-nums; }
.brim-via { display: flex; align-items: center; gap: 0.5rem; margin: 0; color: var(--_muted); font-size: calc(var(--_f) * 0.8125); }
.brim-via .brim-image { width: 1.25rem; height: 1.25rem; border-radius: calc(var(--_r) * 1.25); font-size: calc(var(--_f) * 0.6875); }
.brim-via .brim-svg { width: 12px; height: 12px; }
.brim-actions { border-top: 1px solid var(--_line); padding-top: 0.5rem; }
.brim-panel .brim-action { display: flex; align-items: center; gap: 0.75rem; width: 100%; min-height: 2.875rem; padding: 0 0.5rem; border: 0; border-radius: calc(var(--_r) * 3); background: none; font-weight: 600; text-align: left; text-decoration: none; }
.brim-panel .brim-action:hover { background: var(--_surface); }
.brim-panel .brim-danger { color: light-dark(#b3261e, #ff8a80); }

.brim-account { display: inline-block; font-size: var(--_f); }
.brim-account .brim-button { gap: 0.5rem; background: var(--_accent); color: var(--_on-accent); font: inherit; font-weight: 700; }
.brim-account .brim-button:disabled { opacity: 0.5; cursor: default; }
.brim-account .brim-connected { padding: 0 1rem 0 0.375rem; }
.brim-connected .brim-avatar { width: 2.25rem; height: 2.25rem; outline-width: 2px; }

@media (max-width: 30rem) {
  .brim-modal { margin: auto auto 0; width: 100vw; max-width: 100vw; border-radius: calc(var(--_r) * 7) calc(var(--_r) * 7) 0 0; }
  .brim-modal[open] { animation: brim-up 240ms ease-out; }
  .brim-modal .brim-content { padding-bottom: calc(1.125rem + env(safe-area-inset-bottom)); }
}
@keyframes brim-drive { to { background-position-x: 10px; } }
@keyframes brim-in { from { opacity: 0; transform: translateY(10px) scale(0.98); } }
@keyframes brim-up { from { transform: translateY(100%); } }
@media (prefers-reduced-motion: reduce) {
  .brim-modal[open], .brim-road { animation: none !important; }
}
`;

const ID = "brim-connect-styles";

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
