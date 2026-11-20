/**
 * Graph gestures on modes of flows: they run scflow-core actions by id, inside
 * the transaction of the gesture, and write nothing of the graph. Creating a
 * flow never creates a mode; these gestures are the explicit ways to do it.
 */
import type { MclAccess } from "@scfloworg/core";
import type { InspectModeResult } from "@scfloworg/module-scflow-core";
import { executeModelAction, runRecords as run } from "./modelActions";

type Row = Record<string, unknown>;

function pick(map: unknown, language: string): string {
  if (!map || typeof map !== "object") return "";
  const m = map as Record<string, string>;
  return m[language] || m.en || Object.values(m).find((v) => typeof v === "string" && v) || "";
}

const refOf = (v: unknown) => (typeof v === "string" ? v : v && typeof v === "object" ? String((v as Row).id ?? "") : "");

async function nameOf(mcl: MclAccess, locator: string, schema: string, id: string, language: string): Promise<string> {
  const [row] = await run(mcl, locator, { kind: "query", schema, filters: { id } });
  return pick(row?.display_name, language);
}

/** "Road: A → B → C": the default name of a mode through actors. */
export function modeName(typeName: string, actorNames: string[], bidirectional = false): string {
  const unique = actorNames.filter((n, i) => n && n !== actorNames[i - 1]);
  return `${typeName}: ${unique.join(bidirectional ? " ↔ " : " → ")}`;
}

/**
 * Creates a mode of a type with one stop per actor, in order (an actor may
 * come back, as the end of a round trip), and returns its id. A single actor
 * gives a mode with its first stop, to which more stops are dropped.
 */
export async function createModeThroughActors(mcl: MclAccess, locator: string, modeTypeId: string, actorIds: string[], language: string): Promise<string> {
  const typeName = await nameOf(mcl, locator, "scflow.mode_type", modeTypeId, language);
  const names: string[] = [];
  for (const a of actorIds) names.push(await nameOf(mcl, locator, "scflow.actor", a, language));
  const mode = await executeModelAction<Row>(mcl, locator, "scflow/create_mode", {
    display_name: { [language]: modeName(typeName || "Mode", names) },
    type: modeTypeId,
  });
  await addModeStops(mcl, locator, String(mode.id), actorIds);
  return String(mode.id);
}

/** Appends one stop per actor to a mode, after its last stop. */
export async function addModeStops(mcl: MclAccess, locator: string, modeId: string, actorIds: string[]): Promise<void> {
  for (const actor of actorIds) await executeModelAction(mcl, locator, "scflow/add_mode_stop", { mode: modeId, actor });
}

/**
 * Turns the flows of a grouped edge into one mode of a type. Flows going both
 * ways give a bidirectional mode: the flows of the main direction create it
 * with two stops, the others join it.
 */
export async function createModeFromGroup(mcl: MclAccess, locator: string, flowIds: string[], modeTypeId: string, language: string): Promise<string> {
  const flows = await run(mcl, locator, { kind: "query", schema: "scflow.flow", filters: { or: flowIds.map((id) => ({ id })) } });
  if (!flows.length) throw new Error("no flow to put on a mode");
  const directions = new Map<string, Row[]>();
  for (const f of flows) {
    const key = `${refOf(f.source)}>${refOf(f.destination)}`;
    (directions.get(key) ?? directions.set(key, []).get(key)!).push(f);
  }
  const [main, ...others] = [...directions.values()].sort((a, b) => b.length - a.length);
  const both = others.length > 0 || flows.some((f) => f.bidirectional === true);
  const first = main![0]!;
  const typeName = await nameOf(mcl, locator, "scflow.mode_type", modeTypeId, language);
  const names = [await nameOf(mcl, locator, "scflow.actor", refOf(first.source), language), await nameOf(mcl, locator, "scflow.actor", refOf(first.destination), language)];
  const mode = await executeModelAction<Row>(mcl, locator, "scflow/create_mode_from_flows", {
    flows: main!.map((f) => String(f.id)),
    type: modeTypeId,
    display_name: { [language]: modeName(typeName || "Mode", names, both) },
    ...(both ? { bidirectional: true } : {}),
  });
  for (const f of others.flat()) await executeModelAction(mcl, locator, "scflow/set_flow_mode", { id: String(f.id), mode: String(mode.id) });
  return String(mode.id);
}

/** Puts flows on a mode, or takes them off with null. */
export async function setFlowsMode(mcl: MclAccess, locator: string, flowIds: string[], modeId: string | null): Promise<void> {
  for (const id of flowIds) await executeModelAction(mcl, locator, "scflow/set_flow_mode", { id, mode: modeId });
}

/** The stops, lead times and flows of a mode, as scflow/inspect_mode describes them. */
export function inspectMode(mcl: MclAccess, locator: string, modeId: string): Promise<InspectModeResult> {
  return executeModelAction<InspectModeResult>(mcl, locator, "scflow/inspect_mode", { id: modeId });
}

/** One row of the flow table of a grouped edge or a mode in the property panel. */
export interface EdgeFlowRow {
  id: string;
  /** "A → B", or "A ↔ B" for a bidirectional flow. */
  direction: string;
  item: string;
  name: string;
  lead_time?: string;
  reverse_lead_time?: string;
  [key: string]: unknown;
}

/** Rows of the flow table: direction, item and name of each flow, with lead times when known. */
export async function edgeFlowRows(
  mcl: MclAccess, locator: string, flowIds: string[], language: string,
  leadTimes: Map<string, { lead_time: string | null; reverse_lead_time?: string | null }> = new Map(),
): Promise<EdgeFlowRow[]> {
  if (!flowIds.length) return [];
  const [flows, actors, items] = await Promise.all([
    run(mcl, locator, { kind: "query", schema: "scflow.flow", filters: { or: flowIds.map((id) => ({ id })) } }),
    run(mcl, locator, { kind: "query", schema: "scflow.actor" }),
    run(mcl, locator, { kind: "query", schema: "scflow.item" }),
  ]);
  const actorName = new Map(actors.map((a) => [String(a.id), pick(a.display_name, language)]));
  const itemName = new Map(items.map((i) => [String(i.id), pick(i.display_name, language)]));
  return flows.map((f): EdgeFlowRow => {
    const lead = leadTimes.get(String(f.id));
    return {
      id: String(f.id),
      direction: `${actorName.get(refOf(f.source)) ?? ""} ${f.bidirectional === true ? "↔" : "→"} ${actorName.get(refOf(f.destination)) ?? ""}`,
      item: itemName.get(refOf(f.item)) ?? "",
      name: pick(f.display_name, language),
      ...(lead ? { lead_time: lead.lead_time ?? "", reverse_lead_time: lead.reverse_lead_time ?? "" } : {}),
    };
  }).sort((a, b) => a.direction.localeCompare(b.direction) || a.item.localeCompare(b.item));
}
