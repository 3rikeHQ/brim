type Child = Node | string | false | null | undefined;

/** Builds an element. Text is always set as text, so nothing an app sends becomes markup. */
export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Partial<HTMLElementTagNameMap[K]> = {},
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const element = Object.assign(document.createElement(tag), props);
  element.append(...children.filter((child): child is Node | string => Boolean(child)));
  return element;
}

export const button = (label: string, action: () => unknown, look = "go") =>
  h("button", { type: "button", className: look, onclick: () => void action() }, label);

export const screen = (...children: Child[]) => {
  const main = document.querySelector("main")!;
  main.replaceChildren(
    ...children.filter((child): child is Node | string => Boolean(child)),
    h("p", { className: "brand" }, "Brim passkey wallet, testnet preview"),
  );
};
