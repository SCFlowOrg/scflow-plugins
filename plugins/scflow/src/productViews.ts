/**
 * The creation of the graph of a product from the list of graphs: a command of the Documents panel asks for the item,
 * then creates a graph view that names it (`params.itemId`). Its graph is made when the view opens (graphViews.ts).
 */
import type { DialogService, DocumentsApi, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { pick } from "scflow-graph-core";

export function registerProductViews(ctx: PluginContext, core: CorePluginApi, docs: DocumentsApi | undefined) {
  const names = new Map<string, Map<string, string>>();
  const nameOf = (docId: string, ids: readonly string[]) =>
    ids.map((id) => names.get(docId)?.get(id) || ctx.i18n.t("typePalette.unnamed")).join(", ");
  const read = async (docId: string) => {
    const rows = (await core.mcl.runCommand(core.locatorOf(docId), { kind: "query", schema: "scflow.item" } as never)).after as Array<Record<string, unknown>>;
    const next = new Map(rows.map((row) => [String(row.id), pick(row.name, ctx.i18n.locale)]));
    names.set(docId, next);
    return next;
  };
  /** Asks for one item among `ids`, or among every item of the document. */
  const askItem = async (docId: string, services: { dialogs?: DialogService }, title: string, keep: (id: string) => boolean): Promise<string | undefined> => {
    const items = [...await read(docId)].filter(([id]) => keep(id)).sort((a, b) => a[1].localeCompare(b[1]));
    if (!items.length) return undefined;
    const answer = await services.dialogs?.form?.({
      title,
      fields: [{ key: "item", label: ctx.i18n.t("item.view"), type: "enum", options: items.map(([, name]) => name), required: true }],
      values: { item: items[0]![1] },
    });
    return items.find(([, name]) => name === answer?.["item"])?.[0];
  };
  ctx.place({ commandId: "scflow.graphNewProduct", toolbar: "panel:documents:documents", group: "create", order: 5 });
  ctx.registerHandler("scflow/graph.product.new", async ({ services }) => {
    const docId = docs?.model.get().activeDocId;
    if (!docId || !core.isOpen(docId) || core.isReadOnly(docId)) return;
    const itemId = await askItem(docId, services, ctx.i18n.t("graph.newProduct"), () => true);
    if (itemId) ctx.emit("documents/view.create", { docId, typeId: "graph", params: { itemId } });
  });
  return { nameOf, askItem, refresh: async (docId: string) => void await read(docId) };
}
