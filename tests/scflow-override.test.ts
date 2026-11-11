import { expect, test } from "bun:test";
import type { PluginContext } from "@app/kernel/plugin-api";
import { registerOverrideType } from "../plugins/scflow/src/override";

test("an unchecked or disabled override cannot commit inner defaults", () => {
  let definition: any;
  const ctx = {
    i18n: { t: (key: string) => key },
    ui: { Form: () => null },
    registerValueType: (value: unknown) => { definition = value; return () => {}; },
  } as unknown as PluginContext;
  registerOverrideType(ctx);
  const changes: string[] = [];
  const commits: string[] = [];
  const render = (value: string, disabled = false) => {
    const element = definition.Editor({ value, disabled, config: { type: "enum", default: "round-rectangle" }, onChange: (next: string) => changes.push(next), onCommit: (next: string) => commits.push(next) });
    return element.props.children[2].props.children.props.onCommit;
  };
  render("")("v", "round-rectangle");
  render("none", true)("v", "round-rectangle");
  expect(changes).toEqual([]);
  expect(commits).toEqual([]);
  render("none")("v", "ellipse");
  expect(changes).toEqual(["ellipse"]);
  expect(commits).toEqual(["ellipse"]);
});