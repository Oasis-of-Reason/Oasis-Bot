import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidElement, type ReactNode } from "react";
import { formatDescription } from "../apps/web/src/components/event-description";

function structure(nodes: ReactNode[]): unknown[] {
  return nodes.map(node => isValidElement<{ children: ReactNode }>(node)
    ? [node.type, Array.isArray(node.props.children) ? structure(node.props.children) : node.props.children]
    : node);
}

test("trailing spaces in bold labels and Discord subtext on its own line", () => {
  const text = "The **PixelSync ** group and **Virtual Oasis**.\n-# Our **goal** is inclusion.\nNext line";
  assert.deepEqual(structure(formatDescription(text)), [
    "The ", ["strong", ["PixelSync "]], " group and ", ["strong", ["Virtual Oasis"]], ".\n",
    ["small", ["Our ", ["strong", ["goal"]], " is inclusion."]], "\nNext line",
  ]);
});

test("bare and labelled web links preserve punctuation and ignore code and unsafe schemes", () => {
  const invite = "https://discord.gg/pixelsync";
  const link = formatDescription("[PixelSync](" + invite + ")")[0];
  assert.ok(isValidElement<{ href: string; rel: string; children: string }>(link));
  assert.equal(link.props.href, invite);
  assert.equal(link.props.children, "PixelSync");
  assert.equal(link.props.rel, "noopener noreferrer");
  assert.deepEqual(structure(formatDescription("(" + invite + ").\nhttps://discord.gg/virtual-oasis")),
    ["(", ["a", invite], ").\n", ["a", "https://discord.gg/virtual-oasis"]]);
  assert.deepEqual(structure(formatDescription("`" + invite + "`")), [["code", invite]]);
  assert.deepEqual(structure(formatDescription("[no](javascript:alert)")), ["[no](javascript:alert)"]);
});

test("Discord-style emphasis works across lines and in nested descriptions", () => {
  assert.deepEqual(structure(formatDescription("**Hello**\n*one* _two_ __three__ ~~four~~")), [
    ["strong", ["Hello"]], "\n", ["em", ["one"]], " ", ["em", ["two"]], " ", ["u", ["three"]], " ", ["s", ["four"]],
  ]);
  assert.deepEqual(structure(formatDescription("__***遊ぼう 🦈***__")), [["u", [["strong", [["em", ["遊ぼう 🦈"]]]]]]]);
  assert.deepEqual(structure(formatDescription("**bold *and italic***")), [["strong", ["bold ", ["em", ["and italic"]]]]]);
});

test("code, escaped markers, identifiers, unclosed formatting and HTML stay literal", () => {
  assert.deepEqual(structure(formatDescription("`**example**`")), [["code", "**example**"]]);
  const text = "my_group_name <img src=x>\n**unfinished";
  assert.equal(formatDescription(text).join(""), text);
  assert.equal(formatDescription("\\*literal\\*").join(""), "*literal*");
});
