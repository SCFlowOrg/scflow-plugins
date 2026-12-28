/**
 * What the assistant knows about the active graph: the provider the plugin gives `ai-assistant`. It is computed when
 * the assistant asks, from the model and from the selection of the active graph tab, and names everything.
 */
import type { DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { assistantContext, graphContext, readScope, type PageSelection } from "scflow-graph-core";
import { activeGraph, activeGraphViewKey } from "./graphViews";
import { actorIdsOf, EDGE_SELECTION, HELD_ITEM_SELECTION, ITEM_SELECTION, SCOPE_SELECTION, TRANSFORMATION_SELECTION } from "./graph";
import { ROUTE_SELECTION } from "./edgeGroups";

/** The selection of the tab of the active graph, by kind of entity. */
export function selectionOf(ctx: PluginContext, docs: DocumentsApi | undefined, docId: string | undefined): PageSelection {
  if (!docId) return {};
  const key = activeGraphViewKey(docs, docId, ctx.views);
  let tabId: string | undefined;
  try {
    tabId = ctx.views.capture(docId).tabs.find((tab) => tab.params?.viewKey === key)?.id;
  } catch { tabId = undefined; }
  if (!tabId) return {};
  const ids = (kind: string) => ctx.selection.getAll({ tabId }).filter((entry) => entry.kind === kind).flatMap((entry) => entry.ids);
  return {
    actors: actorIdsOf(ctx.selection.currentAll.get()), scopes: ids(SCOPE_SELECTION), flows: ids(EDGE_SELECTION), items: ids(ITEM_SELECTION),
    heldItems: ids(HELD_ITEM_SELECTION), transformations: ids(TRANSFORMATION_SELECTION), routes: ids(ROUTE_SELECTION),
  };
}

export function contextProvider(ctx: PluginContext, core: CorePluginApi, docs: DocumentsApi | undefined) {
  const docOf = (locator: string) => docs?.model.get().documents.find((doc) => core.isOpen(doc.id) && core.locatorOf(doc.id) === locator)?.id;
  return {
    async current(locator: string) {
      const graph = await activeGraph(core, docs, locator, ctx.views);
      return assistantContext(core.mcl, locator, graph, ctx.i18n.locale, selectionOf(ctx, docs, docOf(locator)));
    },
    /** Without a name, the whole model, or what the actor or route of the active graph holds. */
    async readScope(locator: string, scope?: string) {
      const graph = scope ? undefined : await activeGraph(core, docs, locator, ctx.views);
      const fallback = graph ? await graphContext(core.mcl, locator, graph) : undefined;
      return readScope(core.mcl, locator, ctx.i18n.locale, scope, fallback?.actorId, fallback?.routeId);
    },
  };
}
