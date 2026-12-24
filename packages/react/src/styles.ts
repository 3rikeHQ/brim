/** Follows the host page's colour scheme. Override the --rike-* variables to theme it. */
export const styles = `
.rike-modal {
  box-sizing: border-box; width: min(24rem, 100vw); max-height: min(40rem, 90vh);
  padding: 1rem; border: 1px solid color-mix(in srgb, CanvasText 20%, transparent);
  border-radius: var(--rike-radius, 16px); background: var(--rike-background, Canvas);
  color: var(--rike-text, CanvasText); font: inherit;
}
.rike-modal::backdrop { background: rgb(0 0 0 / 0.5); }
.rike-modal * { box-sizing: border-box; }
.rike-modal header { display: grid; grid-template-columns: 44px 1fr 44px; align-items: center; text-align: center; }
.rike-modal h2 { margin: 0; font-size: 1.1rem; }
.rike-modal button, .rike-modal a, .rike-modal summary { font: inherit; color: inherit; cursor: pointer; }
.rike-modal button:focus-visible, .rike-modal a:focus-visible { outline: 2px solid var(--rike-accent, #6d4aff); outline-offset: 2px; }
.rike-icon { width: 44px; height: 44px; border: 0; background: none; border-radius: 50%; }
.rike-network { margin: 0 0 0.75rem; text-align: center; font-size: 0.85rem; opacity: 0.7; }
.rike-list { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.5rem; }
.rike-wallet {
  display: flex; justify-content: space-between; align-items: center; gap: 1rem; width: 100%;
  min-height: 56px; padding: 0 1rem; border-radius: 12px; background: none; text-align: left;
  border: 1px solid color-mix(in srgb, CanvasText 18%, transparent);
}
.rike-wallet:hover:not(:disabled) { border-color: var(--rike-accent, #6d4aff); }
.rike-wallet:disabled { opacity: 0.45; cursor: default; }
.rike-wallet small { opacity: 0.7; }
.rike-body { display: flex; flex-direction: column; align-items: center; gap: 0.75rem; text-align: center; }
.rike-body p { margin: 0; }
.rike-qr { display: block; width: min(16rem, 100%); height: auto; background: #fff; border-radius: 12px; }
.rike-body .rike-primary, .rike-body .rike-secondary {
  display: flex; align-items: center; justify-content: center; width: 100%; min-height: 48px;
  border-radius: 12px; text-decoration: none; border: 1px solid var(--rike-accent, #6d4aff);
}
.rike-body .rike-primary { background: var(--rike-accent, #6d4aff); color: var(--rike-accent-text, #fff); }
.rike-body .rike-secondary { background: none; }
@media (max-width: 30rem) {
  .rike-modal { margin: auto auto 0; width: 100vw; max-width: 100vw; border-radius: var(--rike-radius, 16px) var(--rike-radius, 16px) 0 0; }
}
`;
