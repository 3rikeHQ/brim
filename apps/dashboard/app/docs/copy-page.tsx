"use client";

import { Check, useCopy } from "../ui";

const inline = (node: Node): string =>
  [...node.childNodes]
    .map((child) => {
      if (child instanceof Text) return child.data;
      if (!(child instanceof HTMLElement)) return "";
      const text = inline(child);
      if (!text) return "";
      switch (child.tagName) {
        case "CODE":
          return `\`${text}\``;
        case "B":
          return `**${text}**`;
        case "A":
          return `[${text}](${(child as HTMLAnchorElement).href})`;
        default:
          return text;
      }
    })
    .join("");

/** The docs as Markdown. Read from the page itself, so the two can never disagree. */
function asMarkdown() {
  const blocks = document.querySelectorAll<HTMLElement>(
    ".docs-body :is(h1, h2, h3, p:not(.docs-end), li, .terms > div, pre)",
  );
  return [...blocks]
    .map((el) => {
      if (el.matches("pre")) return `\`\`\`\n${el.textContent}\n\`\`\``;
      if (el.matches(".terms > div")) {
        return `- \`${el.children[0]!.textContent}\`: ${inline(el.children[1]!)}`;
      }
      if (el.matches(".docs-table li")) {
        return `- ${[...el.children].map(inline).filter(Boolean).join(". ")}`;
      }
      if (el.matches("li")) return `${el.matches("ol > li") ? "1." : "-"} ${inline(el)}`;
      if (el.matches("p")) return inline(el);
      return `${"#".repeat(Number(el.tagName[1]))} ${inline(el)}`;
    })
    .join("\n\n");
}

export function CopyPage() {
  const { copied, copy } = useCopy();
  return (
    <button className="btn plain small" onClick={() => void copy(asMarkdown())}>
      {copied ? (
        <>
          <span className="size-4">
            <Check />
          </span>
          Copied
        </>
      ) : (
        "Copy page for AI"
      )}
    </button>
  );
}
