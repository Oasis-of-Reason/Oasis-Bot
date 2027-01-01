import { openDiscord } from "./discord-link";
import { createElement, type ReactNode } from "react";

const tags = { "**": "strong", "*": "em", "__": "u", "_": "em", "~~": "s" } as const;
type Marker = keyof typeof tags;

function webLink(url: string, label: string, key: number) {
  if (!URL.canParse(url) || !/^https?:\/\//i.test(url)) return null;
  return createElement("a", { key, href: url, onClick: openDiscord, target: "_blank", rel: "noopener noreferrer" }, label);
}

// Only generate known inline elements. All other text stays escaped by React.
function inline(text: string, offset = 0) {
  const nodes: ReactNode[] = [];
  const open: { marker: Marker; index: number }[] = [];
  const tokens = /\\[\\*_`~]|`([^`\n]+)`|\[([^\]\n]+)\]\((https?:\/\/[^\s<>]+?)\)|https?:\/\/[^\s<>`*]+|\*+|_+|~~/gi;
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
      nodes.push(createElement("code", { key: offset + start }, match[1]));
      continue;
    }
    if (match[3]) {
      nodes.push(webLink(match[3], match[2], offset + start) ?? token);
      continue;
    }
    if (/^https?:/i.test(token)) {
      let url = token.replace(/[.,!?;:'"’”\]]+$/, "");
      let balance = 0;
      for (const c of url) balance += c === "(" ? 1 : c === ")" ? -1 : 0;
      while (balance < 0 && url.endsWith(")")) {
        url = url.slice(0, -1);
        balance++;
      }
      const marker = open.at(-1)?.marker;
      if (marker && url.endsWith(marker)) url = url.slice(0, -marker.length);
      nodes.push(webLink(url, url, offset + start) ?? url);
      // Let the tokenizer handle punctuation and closing formatting markers.
      tokens.lastIndex = cursor = start + url.length;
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
    while (rest && (/\S/.test(before) || (/[ \t]/.test(before) && !word.test(after)))) {
      const last = open.at(-1);
      if (!last || !rest.startsWith(last.marker)) break;
      open.pop();
      const children = nodes.splice(last.index + 1);
      nodes[last.index] = createElement(tags[last.marker], { key: "style-" + (offset + start) + "-" + rest.length }, children);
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

export function formatDescription(text: string) {
  const nodes: ReactNode[] = [];
  let cursor = 0;
  for (const match of text.matchAll(/^-# [^\r\n]+/gm)) {
    if (match.index > cursor) nodes.push(...inline(text.slice(cursor, match.index), cursor));
    nodes.push(createElement("small", { key: "sub-" + match.index }, inline(match[0].slice(3))));
    cursor = match.index + match[0].length;
  }
  return [...nodes, ...inline(text.slice(cursor), cursor)];
}

export function EventDescription({ text }: { text: string }) {
  return <p className="event-description">{formatDescription(text)}</p>;
}
