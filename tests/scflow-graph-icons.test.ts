import { expect, test } from "bun:test";
import manifest from "../packages/scflow-graph-core/module.yaml";
import { GRAPH_MODULE } from "../packages/scflow-graph-core/actions";
import { GRAPH_ICONS, ICONS_BY_DOMAIN, routeTypeIcon } from "../packages/scflow-graph-core/icons";
import { useDomainIconCells } from "../plugins/scflow/src/domainIcon";

const m = manifest as any;

test("graph_icon is a curated enum with no-icon, customer person and money", () => {
  expect(GRAPH_ICONS).toContain("");
  expect(GRAPH_ICONS).toContain("person");
  expect(GRAPH_ICONS).toContain("money");
});

test("every domain icon belongs to the enum; person is physical and service", () => {
  for (const icons of Object.values(ICONS_BY_DOMAIN)) for (const icon of icons) expect(GRAPH_ICONS).toContain(icon);
  expect(ICONS_BY_DOMAIN.physical).toContain("person");
  expect(ICONS_BY_DOMAIN.service).toContain("person");
});

test("style actions restrict icons to the enum", () => {
  const action = m.actions.find((a: any) => a.id === "graph/style_actor_type");
  expect(action.parameters.properties.icon.enum).toEqual(GRAPH_ICONS);
});

test("graph/style_from_image cites only actions it uses, all declared in the module", () => {
  const skill = m.skills.find((s: any) => s.id === "graph/style_from_image");
  const body = (GRAPH_MODULE as any).skills.style_from_image as string;
  const cited = [...body.matchAll(/`((?:graph|scflow)\/[a-z_]+)`/g)].map((x) => x[1]).filter((id) => id !== "scflow/image_to_model");
  for (const id of cited) expect(skill.uses).toContain(id);
  const ids = m.actions.map((a: any) => a.id);
  for (const id of skill.uses) expect(ids).toContain(id);
  expect(body).not.toContain("warehouse");
});

test("icon cells of the UI use the domain picker", () => {
  const ui = useDomainIconCells({ f: [{ key: "graph.icon", type: "icon", config: {} }, { key: "icon", type: "scflow:override", config: { type: "icon" } }] });
  expect(ui.f[0]!.type).toBe("scflow:domain_icon");
  expect((ui.f[1]!.config as any).type).toBe("scflow:domain_icon");
});

test("a route type shows its chosen icon, else the one of its domains, the physical one first", () => {
  expect(routeTypeIcon({ domains: ["information", "physical"] })).toBe("truck");
  expect(routeTypeIcon({ domains: ["information"] })).toBe("server");
  expect(routeTypeIcon({ domains: ["financial"] })).toBe("banknote");
  expect(routeTypeIcon({ domains: ["service"], graph: { icon: "" } })).toBe("handshake");
  expect(routeTypeIcon({ domains: ["physical"], graph: { icon: "ship" } })).toBe("ship");
});
