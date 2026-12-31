/** What the labels of the edges show: as the edge, its type or its graph says. */
import { pick } from "./index";

/** The longest a description is shown as a label. */
const LENGTH = 40;

/** The first line of a description, without its markdown marks. */
function firstLine(row: Record<string, unknown>, language: string): string {
  const line = pick(row.description, language).split("\n")
    .map((text) => text.replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/^\s*(#+|>|[-*+]|\d+\.)\s+/, "").replace(/[*`]|__|~~/g, "").trim())
    .find(Boolean) ?? "";
  return line.length > LENGTH ? `${line.slice(0, LENGTH - 1).trimEnd()}…` : line;
}

/** The description of the flows or routes an edge stands for, when they all have the same; else nothing. */
export function descriptionLabel(rows: readonly Record<string, unknown>[], language: string): string {
  const lines = new Set(rows.map((row) => firstLine(row, language)));
  return lines.size === 1 ? [...lines][0]! : "";
}

/** The choice of the edge, else nothing when its graph hides labels, else that of its type, the type name by default. */
function content(kinds: readonly string[], chosen: unknown, type: unknown, graph: string): string {
  const known = (value: unknown) => (typeof value === "string" && kinds.includes(value) ? value : undefined);
  return known(chosen) ?? (graph === "none" ? graph : known(type) ?? "type");
}

/** What a flow edge shows. A choice a flow edge does not have is that of its graph. */
export const flowContent = (chosen: unknown, type: unknown, graph: string): string => content(["type", "items", "description", "none"], chosen, type, graph);

/** The same for a route leg. */
export const routeContent = (chosen: unknown, type: unknown, graph: string): string => content(["type", "route", "schedule", "description", "none"], chosen, type, graph);

/** What a flow type or a route type chose for its edges, on its look. */
export const typeChoice = (type: Record<string, unknown> | undefined, field: "label_content" | "route_icon"): unknown =>
  (type?.graph as Record<string, unknown> | undefined)?.[field];
