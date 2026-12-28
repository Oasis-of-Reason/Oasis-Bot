import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidElement, type ReactNode } from "react";
import { formatDescription } from "../apps/web/src/components/event-description";

function structure(nodes: ReactNode[]): unknown[] {
  return nodes.map(node => isValidElement<{ children: ReactNode }>(node)
    ? [node.type, Array.isArray(node.props.children) ? structure(node.props.children) : node.props.children]
    : node);
}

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
