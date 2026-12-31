/**
 * Tags panel: the tags of the document with how many elements carry each; a
 * click highlights those elements on the graph without selecting them. With
 * elements selected, only the tags they carry are listed until "Show all", a box
 * on each shows whether all, some or none carry it and adds or removes it, and a
 * field creates a tag. With an actor or a route selected, a box also lists the tags of what
 * is inside it. Writes go through handlers
 * that run the tag actions of scflow, so each gesture is one undo step.
 */
import { useEffect, useState } from "react";
import type { PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { actorMarks, ANNOTABLE, drawnAs, graphRouteOf, groupTagsOf, interiorOf, listTags, productItemsOf, projectEdges, projectNodes, type ListedTag } from "scflow-graph-core";
import { activeGraph } from "./graphViews";
import { highlight } from "./highlight";
import { executeModelAction } from "../../../packages/scflow-graph-core/modelActions";

export function registerTags(ctx: PluginContext, core: CorePluginApi): () => void {
  const docs = ctx.useApi("documents");

  type Payload = { docId?: string; entities?: string[]; tag?: string };
  const writes = [["scflow/tags.add", "scflow/add_tags"], ["scflow/tags.remove", "scflow/remove_tags"]] as const;
  for (const [event, action] of writes) {
    ctx.registerHandler<Payload>(event, async ({ payload }) => {
      if (!payload?.docId || !payload.tag || !payload.entities?.length) return;
      const locator = core.locatorOf(payload.docId);
      for (const entity of payload.entities) await executeModelAction(core.mcl, locator, action, { entity, tags: [payload.tag] });
      ctx.emit("scflow/graph.refresh", { docId: payload.docId });
    });
  }

  // Grouping is a reading of one graph: the active one.
  ctx.registerHandler<Payload & { graph?: string; grouped?: boolean }>("scflow/tags.group", async ({ payload }) => {
    if (!payload?.docId || !payload.tag || !payload.graph || core.isReadOnly(payload.docId)) return;
    await executeModelAction(core.mcl, core.locatorOf(payload.docId), "graph/set_tag_grouping", { graph: payload.graph, tag: payload.tag, grouped: payload.grouped === true });
    ctx.emit("scflow/graph.refresh", { docId: payload.docId });
  });

  /**
   * The elements of a document selected on a graph or a table. What the type
   * palette marks is left out: a cleared graph selection falls back to it, and a
   * type would be tagged unnoticed.
   */
  const pickedIn = (docId: string | undefined) => {
    const current = ctx.selection.currentAll.get();
    if (JSON.stringify(current) === JSON.stringify(ctx.selection.getAll("panel:scflow.type_palette"))) return [];
    return [...new Set(current
      .filter((e) => ANNOTABLE.includes(e.kind.replace("core-plugin:", "")) && (e.context as { docId?: unknown } | undefined)?.docId === docId)
      .flatMap((e) => e.ids))];
  };
  const holdersIn = (ids: readonly string[]) => ctx.selection.currentAll.get()
    .filter((e) => e.kind === "core-plugin:actor" || e.kind === "core-plugin:route").flatMap((e) => e.ids).filter((id) => ids.includes(id));
  const row = { display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" } as const;
  const box = { ...row, padding: 8, fontSize: 13 } as const;
  const muted = { opacity: 0.6 } as const;

  const TagsPanel = () => {
    // useT() only subscribes to locale changes; plugin messages resolve through ctx.i18n.t.
    ctx.hooks.useT();
    const t = (key: string) => ctx.i18n.t(key);
    const language = ctx.i18n.locale;
    const [docId, setDocId] = useState(docs?.model.get().activeDocId ?? undefined);
    const [tags, setTags] = useState<ListedTag[]>([]);
    const [source, setSource] = useState(highlight.get()?.source);
    const [picked, setPicked] = useState<string[]>([]);
    const [draft, setDraft] = useState("");
    const [all, setAll] = useState(false);
    const [inside, setInside] = useState(false);
    /** What is inside the selected actors and routes, when it is listed too. */
    const [interior, setInterior] = useState<string[]>([]);
    const pickedKey = picked.join();
    const holders = holdersIn(picked);
    const holderKey = holders.join();
    /** The tags that something drawn on the graph carries. */
    const [drawn, setDrawn] = useState<Set<string>>(new Set());

    /** The graph the grouping buttons act on, with the tags that group there. */
    const [grouping, setGrouping] = useState<{ graph: string; tags: string[] }>();
    useEffect(() => highlight.subscribe(() => setSource(highlight.get()?.source)), []);
    useEffect(() => docs?.model.subscribe(() => setDocId(docs.model.get().activeDocId ?? undefined)), []);
    useEffect(() => {
      const read = () => setPicked(pickedIn(docId));
      read();
      return ctx.selection.currentAll.subscribe(read);
    }, [docId]);

    useEffect(() => { setAll(false); }, [docId, pickedKey]);

    useEffect(() => {
      if (!docId) { setTags([]); return; }
      let alive = true;
      const load = async (attempt = 0): Promise<void> => {
        if (!core.isOpen(docId)) { setTags([]); return; }
        try {
          const locator = core.locatorOf(docId);
          const listed = await listTags(core.mcl, locator, language);
          const graphId = listed.length ? await activeGraph(core, docs, locator, ctx.views) : undefined;
          const boxes = graphId ? await projectNodes(core.mcl, locator, graphId, "en") : [];
          const edges = graphId ? await projectEdges(core.mcl, locator, graphId, "en", boxes) : [];
          // The graph of an actor or a route draws sources and demands as marks.
          const nodes = graphId ? [...boxes, ...(await actorMarks(core.mcl, locator, graphId, boxes, "en", edges)).nodes] : [];
          const within = inside && holders.length ? await interiorOf(core.mcl, locator, holders) : [];
          // The graph of a route and the graph of a product group nothing.
          const groups = graphId && !(await graphRouteOf(core.mcl, locator, graphId)) && !(await productItemsOf(core.mcl, locator, graphId)).length;
          const grouped = groups ? { graph: graphId, tags: await groupTagsOf(core.mcl, locator, graphId) } : undefined;
          if (!alive) return;
          setGrouping(grouped);
          setInterior(within);
          setTags(listed);
          setDrawn(new Set(listed.filter((entry) => entry.lit.some((id) => drawnAs(id, nodes, edges).length)).map((entry) => entry.tag)));
        } catch {
          // Reads can be refused while a transaction is prepared.
          if (alive && attempt < 5) setTimeout(() => void load(attempt + 1), 80 * (attempt + 1));
          else if (alive) setTags([]);
        }
      };
      void load();
      const off = core.onChange(docId, () => void load());
      const offViews = docs?.model.subscribe(() => void load());
      return () => { alive = false; off(); offViews?.(); };
    }, [docId, language, inside, holderKey]);

    if (!docId) return <div style={{ ...box, ...muted }}>{t("tags.noDocument")}</div>;
    const detail = (entry: ListedTag) => Object.entries(entry.counts).map(([kind, count]) => `${t(`notes.kind.${kind}`)} : ${count}`).join(", ");
    const active = tags.find((entry) => source === `tag:${entry.tag}`);
    const restricted = picked.length > 0 && !all;
    const listedFor = new Set([...picked, ...interior]);
    const visible = restricted ? tags.filter((entry) => entry.carriers.some((id) => listedFor.has(id))) : tags;
    // The origin makes the event open a transaction, hence an undo step.
    const write = (event: string, tag: string) => ctx.emit(event, { docId, tag, entities: picked }, { origin: "ui" });
    const create = () => {
      const tag = draft.trim();
      if (!tag || !picked.length) return;
      write("scflow/tags.add", tag);
      setDraft("");
    };
    /** A box that adds the tag to the selection, or removes it when all of it carries it. */
    const carried = (entry: ListedTag) => {
      const carriers = new Set(entry.carriers);
      const count = picked.filter((id) => carriers.has(id)).length;
      const all = count === picked.length;
      const state = all ? "all" : count ? "some" : "none";
      const label = `${t(`tags.carried.${state}`)} ${t(all ? "tags.remove" : "tags.add")}`;
      return (
        <input type="checkbox" checked={all} title={label} aria-label={`#${entry.tag} : ${label}`}
          ref={(box) => { if (box) box.indeterminate = state === "some"; }}
          onChange={() => write(all ? "scflow/tags.remove" : "scflow/tags.add", entry.tag)} />
      );
    };
    /** The button that makes a tag group in the active graph. */
    const groups = (entry: ListedTag) => {
      const on = !!grouping?.tags.includes(entry.tag);
      const label = t(!grouping ? "tags.noGroupingGraph" : on ? "tags.ungroup" : "tags.group");
      return (
        <button type="button" title={label} aria-label={`#${entry.tag} : ${label}`} aria-pressed={on} disabled={!grouping || core.isReadOnly(docId)}
          style={{ border: "1px solid var(--border, #ccc)", borderRadius: 4, padding: "0 5px", cursor: "pointer", ...(on ? { borderColor: "#2563eb", boxShadow: "0 0 0 1px #2563eb" } : { opacity: 0.6 }) }}
          onClick={() => ctx.emit("scflow/tags.group", { docId, tag: entry.tag, graph: grouping!.graph, grouped: !on }, { origin: "ui" })}>
          ⧉
        </button>
      );
    };
    return (
      <div style={box}>
        <div style={{ ...row, width: "100%", alignItems: "center" }}>
          <input type="text" value={draft} disabled={!picked.length} placeholder={t(picked.length ? "tags.new" : "tags.selectFirst")} aria-label={t("tags.new")}
            style={{ width: 260, font: "inherit", padding: 4, background: "transparent", color: "inherit", border: "1px solid var(--border, #ccc)", borderRadius: 4 }}
            onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter") create(); }} />
          <button type="button" disabled={!picked.length || !draft.trim()} onClick={create}
            style={{ padding: "2px 10px", borderRadius: 4, border: "1px solid var(--border, #ccc)" }}>{t("tags.create")}</button>
          {picked.length ? <button type="button" onClick={() => setAll(!all)}
            style={{ padding: "2px 10px", borderRadius: 4, border: "1px solid var(--border, #ccc)" }}>{t(all ? "notes.showSelected" : "notes.showAll")}</button> : null}
          {restricted && holders.length ? (
            <label style={{ ...row, alignItems: "center" }}>
              <input type="checkbox" checked={inside} onChange={(e) => setInside(e.target.checked)} />
              {t("notes.inside")}
            </label>
          ) : null}
        </div>
        {visible.length ? null : <div style={muted}>{t(tags.length ? "tags.noneOnSelection" : "tags.none")}</div>}
        {visible.map((entry) => (
          <span key={entry.tag} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
            {picked.length ? carried(entry) : null}
            <button type="button" title={detail(entry)} aria-pressed={active === entry}
              style={{ border: "1px solid var(--border, #ccc)", borderRadius: 999, padding: "2px 10px", cursor: "pointer", ...(active === entry ? { borderColor: "#2563eb", boxShadow: "0 0 0 1px #2563eb" } : {}) }}
              onClick={() => highlight.set(active === entry ? null : { docId, ids: entry.lit, source: `tag:${entry.tag}` })}>
              #{entry.tag} <span style={muted}>{entry.total}</span>
            </button>
            {groups(entry)}
          </span>
        ))}
        {active && !drawn.has(active.tag) ? <em style={{ ...muted, width: "100%" }}>{t("tags.notInGraph")}</em> : null}
      </div>
    );
  };

  const offPanel = ctx.contribute({ id: "tags", surface: "bottomPanel", component: TagsPanel, title: ctx.i18n.t("tags.title"), order: 60 });
  return () => { offPanel(); highlight.set(null); };
}
