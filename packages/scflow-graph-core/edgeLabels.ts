/** The label one edge is given in place of the labels of its graph (`graph_edge.label_content`). */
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

/** What a flow edge shows: the choice of the edge when a flow has it, else that of its graph. */
export const flowContent = (chosen: unknown, graph: string): string =>
  chosen === "type" || chosen === "items" || chosen === "description" || chosen === "none" ? chosen : graph;

/** The same for a route leg. */
export const routeContent = (chosen: unknown, graph: string): string =>
  chosen === "type" || chosen === "route" || chosen === "schedule" || chosen === "description" || chosen === "none" ? chosen : graph;
