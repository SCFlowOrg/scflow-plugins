/**
 * Presentation model actions of SCFLOW graphs: type looks, edge looks, node
 * positions, orientation and note callouts, declared in module.yaml. They act on
 * the graph given by id or name, or on the document's graph when omitted.
 */
import type { MclAccess, ModelActionDefinition } from "@scfloworg/core";
import { defineModule } from "@scfloworg/module";
import manifest from "./module.yaml";
import { ensureGraph, findGraph, hideNote, moveAnnotation, moveNode, placeActors, refId, setGraphContext, showNote, type FlowDirection } from "./index";
import { runRecords } from "./modelActions";

type Row = Record<string, unknown>;
export type GraphAction = ModelActionDefinition<any, any>;

const run = runRecords;

function namesOf(row: Row): string[] {
  const map = row.display_name;
  if (!map || typeof map !== "object") return [];
  return Object.values(map as Row).filter((v): v is string => typeof v === "string" && v !== "");
}

/** Resolves an id or an exact display name (any language) of one instance. */
async function resolve(mcl: MclAccess, locator: string, schema: string, ref: unknown, param: string): Promise<Row> {
  if (typeof ref !== "string" || ref === "") throw new Error(`parameter "${param}": expected the id or the name of a ${schema}`);
  const rows = await run(mcl, locator, { kind: "query", schema });
  const byId = rows.find((r) => r.id === ref);
  if (byId) return byId;
  const byName = rows.filter((r) => namesOf(r).includes(ref));
  if (byName.length === 1) return byName[0]!;
  if (byName.length === 0) throw new Error(`parameter "${param}": ${schema} "${ref}" not found`);
  throw new Error(`parameter "${param}": ${schema} name "${ref}" is ambiguous, it matches ${byName.map((r) => r.id).join(", ")}`);
}

/** The graph designated by `ref`, or the document's graph. */
async function graphOf(mcl: MclAccess, locator: string, ref: unknown): Promise<string> {
  if (ref !== undefined && ref !== null && ref !== "") return String((await resolve(mcl, locator, "graph.flow_graph", ref, "graph")).id);
  const graphId = await findGraph(mcl, locator);
  if (!graphId) throw new Error("the document has no graph yet");
  return graphId;
}

/** Copies the defined parameters among `keys`; refuses an empty change. */
function changes(params: Row, keys: readonly string[]): Row {
  const input: Row = {};
  for (const key of keys) if (params[key] !== undefined) input[key] = params[key];
  if (Object.keys(input).length === 0) throw new Error(`expected at least one of: ${keys.join(", ")}`);
  return input;
}

const SHAPES = ["none", "round-rectangle", "rectangle", "ellipse", "diamond", "hexagon"] as const;
const graphParam = { type: "string", description: "Id or name of the graph; the document's graph when omitted." };
const colorParam = { type: "string", description: "CSS color, e.g. \"#22c55e\"." };
const NODE_LOOK = {
  color: colorParam,
  icon: { type: "string", description: "Lucide icon name, e.g. \"truck\"." },
  icon_variant: { type: "string", enum: ["outline", "silhouette"] },
  shape: { type: "string", enum: SHAPES },
  label_position: { type: "string", enum: ["inside", "above", "below"] },
};
const NODE_LOOK_KEYS = Object.keys(NODE_LOOK);

/** A style action editing the flat look fields of one type schema. */
function styleAction(schema: string, noun: string): GraphAction {
  return {
    id: `graph/style_${schema.slice(schema.indexOf(".") + 1)}`,
    title: `Style ${noun}`,
    description: `Changes the look of the graph nodes of every ${noun.replace(/ type$/, "")} of one ${noun}, in all graphs. Only the given fields change.`,
    parameters: {
      type: "object",
      properties: { type: { type: "string", description: `Id or name of the ${noun}.` }, ...NODE_LOOK },
      required: ["type"],
      additionalProperties: false,
    },
    async execute(mcl, locator, params: Row) {
      const type = await resolve(mcl, locator, schema, params.type, "type");
      const input = changes(params, NODE_LOOK_KEYS);
      await run(mcl, locator, { kind: "update", schema, filters: { id: type.id }, input: { graph: input } });
      return { type: type.id, ...input };
    },
  };
}

export const GRAPH_ACTIONS: readonly GraphAction[] = [
  styleAction("scflow.actor_type", "actor type"),
  styleAction("scflow.item_type", "item type"),
  styleAction("scflow.transformation_type", "transformation type"),
  {
    id: "graph/style_scope",
    title: "Style scope lane",
    description: "Changes the color or the group of the lanes showing one scope, in all graphs.",
    parameters: {
      type: "object",
      properties: {
        scope: { type: "string", description: "Id or name of the scope." },
        color: colorParam,
        group: { type: "string", description: "Lane group name; empty = ungrouped." },
      },
      required: ["scope"],
      additionalProperties: false,
    },
    async execute(mcl, locator, params: Row) {
      const scope = await resolve(mcl, locator, "scflow.scope", params.scope, "scope");
      const input = changes(params, ["color", "group"]);
      await run(mcl, locator, { kind: "update", schema: "scflow.scope", filters: { id: scope.id }, input: { graph: input } });
      return { scope: scope.id, ...input };
    },
  },
  {
    id: "graph/format_edge",
    title: "Format flow edge",
    description: "Changes how one flow is drawn in one graph (color, line style, routing, bend position). Other graphs keep their own look.",
    parameters: {
      type: "object",
      properties: {
        flow: { type: "string", description: "Id of the flow." },
        graph: graphParam,
        color: { type: "string", description: "CSS color; empty string = graph default." },
        line_style: { type: "string", enum: ["solid", "dashed", "dotted"] },
        routing: { type: "string", enum: ["taxi", "straight", "curved"] },
        taxi_turn: { type: "number", minimum: 0, maximum: 1, description: "Position of the middle segment of a taxi edge, 0 to 1 (0.5 = centred)." },
        curve_distance: { type: "number", description: "Signed bend of a curved edge in graph pixels (default 40)." },
      },
      required: ["flow"],
      additionalProperties: false,
    },
    async execute(mcl, locator, params: Row) {
      const graphId = await graphOf(mcl, locator, params.graph);
      const input = changes(params, ["color", "line_style", "routing", "taxi_turn", "curve_distance"]);
      if (input.taxi_turn !== undefined) {
        const turn = Number(input.taxi_turn);
        if (!Number.isFinite(turn) || turn < 0 || turn > 1) throw new Error('parameter "taxi_turn": expected a number from 0 to 1');
      }
      const edges = (await run(mcl, locator, { kind: "query", schema: "graph.graph_edge", filters: { graph: graphId } }))
        .filter((e) => refId(e.flow) === params.flow);
      if (edges.length === 0) throw new Error(`flow "${String(params.flow)}" is not shown in this graph`);
      await run(mcl, locator, { kind: "update", schema: "graph.graph_edge", filters: { or: edges.map((e) => ({ id: e.id })) }, input });
      return { flow: params.flow, graph: graphId, edges: edges.map((e) => e.id), ...input };
    },
  },
  {
    id: "graph/set_graph_orientation",
    title: "Set graph orientation",
    description: "Sets the flow direction of a graph.",
    parameters: {
      type: "object",
      properties: { graph: graphParam, orientation: { type: "string", enum: ["left-to-right", "right-to-left"] } },
      required: ["orientation"],
      additionalProperties: false,
    },
    async execute(mcl, locator, params: Row) {
      if (params.orientation !== "left-to-right" && params.orientation !== "right-to-left") {
        throw new Error('parameter "orientation": expected "left-to-right" or "right-to-left"');
      }
      const graphId = await graphOf(mcl, locator, params.graph);
      await run(mcl, locator, { kind: "update", schema: "graph.flow_graph", filters: { id: graphId }, input: { orientation: params.orientation } });
      return { graph: graphId, orientation: params.orientation };
    },
  },
  {
    id: "graph/move_node",
    title: "Move actor node",
    description: "Places an actor at a position of a graph (adding it to the graph when absent), optionally in the lane of a scope; lane \"\" leaves every lane.",
    parameters: {
      type: "object",
      properties: {
        actor: { type: "string", description: "Id or name of the actor." },
        x: { type: "number" },
        y: { type: "number" },
        lane: { type: "string", description: "Id or name of the scope whose lane receives the node; \"\" = no lane." },
        graph: graphParam,
      },
      required: ["actor", "x", "y"],
      additionalProperties: false,
    },
    async execute(mcl, locator, params: Row) {
      const x = Number(params.x), y = Number(params.y);
      if (!Number.isFinite(x) || !Number.isFinite(y)) throw new Error('parameters "x" and "y": expected numbers');
      const graphId = await graphOf(mcl, locator, params.graph);
      const actor = await resolve(mcl, locator, "scflow.actor", params.actor, "actor");
      let laneId: string | null | undefined;
      if (params.lane === "") laneId = null;
      else if (params.lane !== undefined) {
        const scope = await resolve(mcl, locator, "scflow.scope", params.lane, "lane");
        const lanes = await run(mcl, locator, { kind: "query", schema: "graph.graph_lane", filters: { graph: graphId } });
        const lane = lanes.find((l) => refId(l.scope) === scope.id);
        if (!lane) throw new Error(`scope "${String(params.lane)}" has no lane in this graph`);
        laneId = String(lane.id);
      }
      const nodes = await run(mcl, locator, { kind: "query", schema: "graph.graph_node", filters: { graph: graphId } });
      let nodeId = nodes.find((n) => refId(n.actor) === actor.id)?.id as string | undefined;
      if (!nodeId) [nodeId] = await placeActors(mcl, locator, graphId, [String(actor.id)], { x, y }, laneId);
      await moveNode(mcl, locator, nodeId!, { x, y }, laneId);
      return { node: nodeId, graph: graphId, x, y, lane: laneId ?? null };
    },
  },
  {
    id: "graph/show_note_annotation",
    title: "Show note in graph",
    description: "Draws a note as a callout next to its entity in a graph; x/y are the offset from the entity, width the callout width.",
    parameters: {
      type: "object",
      properties: {
        note: { type: "string", description: "Id of the note." },
        graph: graphParam,
        x: { type: "number" },
        y: { type: "number" },
        width: { type: "number" },
      },
      required: ["note"],
      additionalProperties: false,
    },
    async execute(mcl, locator, params: Row) {
      const graphId = await graphOf(mcl, locator, params.graph);
      const [note] = await run(mcl, locator, { kind: "query", schema: "scflow.note", filters: { id: String(params.note ?? "") } });
      if (!note) throw new Error(`parameter "note": no note with id "${String(params.note)}"`);
      const id = await showNote(mcl, locator, graphId, String(note.id));
      if (params.x !== undefined || params.y !== undefined) {
        const [current] = await run(mcl, locator, { kind: "query", schema: "graph.graph_annotation", filters: { id } });
        await moveAnnotation(mcl, locator, id, { x: Number(params.x ?? current?.x ?? 40), y: Number(params.y ?? current?.y ?? -60) });
      }
      if (params.width !== undefined) {
        await run(mcl, locator, { kind: "update", schema: "graph.graph_annotation", filters: { id }, input: { width: Number(params.width) } });
      }
      return { annotation: id, graph: graphId };
    },
  },
  {
    id: "graph/hide_note_annotation",
    title: "Hide note in graph",
    description: "Removes the callout of a note from a graph; the note itself stays.",
    parameters: {
      type: "object",
      properties: { note: { type: "string", description: "Id of the note." }, graph: graphParam },
      required: ["note"],
      additionalProperties: false,
    },
    async execute(mcl, locator, params: Row) {
      const graphId = await graphOf(mcl, locator, params.graph);
      await hideNote(mcl, locator, graphId, String(params.note ?? ""));
      return { note: params.note, graph: graphId };
    },
  },
  {
    id: "graph/ensure_graph",
    title: "Prepare the graph of a view",
    description: "Finds the graph of a view, or creates it. A view runs it when it opens.",
    parameters: {
      type: "object",
      properties: {
        view_key: { type: "string" },
        name: { type: "string" },
        orientation: { type: "string", enum: ["left-to-right", "right-to-left"] },
        context_actor: { type: "string" },
      },
      required: ["view_key", "name"],
      additionalProperties: false,
    },
    async execute(mcl, locator, params: Row) {
      const viewKey = String(params.view_key);
      const existing = await findGraph(mcl, locator, viewKey);
      const graph = await ensureGraph(mcl, locator, String(params.name), (params.orientation as FlowDirection | undefined) ?? "left-to-right", viewKey);
      if (!existing && params.context_actor) await setGraphContext(mcl, locator, graph, String(params.context_actor), false);
      return { graph };
    },
  },
];

type Context = MclAccess & { locator: string };

/** The bodies of the actions of the module, by name. */
export const GRAPH_CODE = {
  actions: Object.fromEntries(
    GRAPH_ACTIONS.map((action) => [action.id.slice("graph/".length), (context: Context, params: unknown) => action.execute(context, context.locator, params as never)]),
  ),
};

export const GRAPH_MODULE = defineModule(manifest as never, GRAPH_CODE as never);
