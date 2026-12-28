import { createElement, type ReactNode } from "react";

const tags = { "**": "strong", "*": "em", "__": "u", "_": "em", "~~": "s" } as const;
type Marker = keyof typeof tags;

// Only generate known inline elements. All other text stays escaped by React.
export function formatDescription(text: string) {
  const nodes: ReactNode[] = [];
  const open: { marker: Marker; index: number }[] = [];
  const tokens = /\\[\\*_`~]|`([^`\n]+)`|\*+|_+|~~/g;
  let cursor = 0;
  for (const match of text.matchAll(tokens)) {
    const token = match[0];
    const start = match.index;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    cursor = start + token.length;
    if (token[0] === "\\") {
      nodes.push(token.slice(1));
      continue;
    }
    if (match[1]) {
      nodes.push(createElement("code", { key: start }, match[1]));
      continue;
    }
    const before = text[start - 1] ?? "";
    const after = text[cursor] ?? "";
    const word = /[\p{L}\p{N}]/u;
    if (token.length > 3 || (token[0] === "_" && word.test(before) && word.test(after))) {
      nodes.push(token);
      continue;
    }
    let rest = token;
    // Close the innermost marker first, including nested ***bold italics***.
    while (rest && /\S/.test(before)) {
      const last = open.at(-1);
      if (!last || !rest.startsWith(last.marker)) break;
      open.pop();
      const children = nodes.splice(last.index + 1);
      nodes[last.index] = createElement(tags[last.marker], { key: start + rest.length }, children);
      rest = rest.slice(last.marker.length);
    }
    if (!/\S/.test(after) || open.length >= 12) {
      if (rest) nodes.push(rest);
      continue;
    }
    while (rest) {
      const marker = rest.slice(0, 2) as Marker;
      // Keep unmatched opening markers in the output as literal text.
      open.push({ marker, index: nodes.length });
      nodes.push(marker);
      rest = rest.slice(marker.length);
    }
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

export function EventDescription({ text }: { text: string }) {
  return <p className="event-description">{formatDescription(text)}</p>;
}
