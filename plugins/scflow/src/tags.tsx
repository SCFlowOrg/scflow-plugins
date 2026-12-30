/**
 * Tags panel: the tags of the document with how many elements carry each; a
 * click highlights those elements on the graph without selecting them.
 */
import { useEffect, useState } from "react";
import type { PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { drawnAs, listTags, projectEdges, projectNodes, type ListedTag } from "scflow-graph-core";
import { activeGraph } from "./graphViews";
import { highlight } from "./highlight";

export function registerTags(ctx: PluginContext, core: CorePluginApi): () => void {
  const docs = ctx.useApi("documents");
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
    /** The tags that something drawn on the graph carries. */
    const [drawn, setDrawn] = useState<Set<string>>(new Set());

    useEffect(() => highlight.subscribe(() => setSource(highlight.get()?.source)), []);
    useEffect(() => docs?.model.subscribe(() => setDocId(docs.model.get().activeDocId ?? undefined)), []);

    useEffect(() => {
      if (!docId) { setTags([]); return; }
      let alive = true;
      const load = async (attempt = 0): Promise<void> => {
        if (!core.isOpen(docId)) { setTags([]); return; }
        try {
          const locator = core.locatorOf(docId);
          const listed = await listTags(core.mcl, locator, language);
          const graphId = listed.length ? await activeGraph(core, docs, locator, ctx.views) : undefined;
          const nodes = graphId ? await projectNodes(core.mcl, locator, graphId, "en") : [];
          const edges = graphId ? await projectEdges(core.mcl, locator, graphId, "en", nodes) : [];
          if (!alive) return;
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
    }, [docId, language]);

    if (!docId) return <div style={{ ...box, ...muted }}>{t("tags.noDocument")}</div>;
    if (!tags.length) return <div style={{ ...box, ...muted }}>{t("tags.none")}</div>;
    const detail = (entry: ListedTag) => Object.entries(entry.counts).map(([kind, count]) => `${t(`notes.kind.${kind}`)} : ${count}`).join(", ");
    const active = tags.find((entry) => source === `tag:${entry.tag}`);
    return (
      <div style={box}>
        {tags.map((entry) => (
          <button key={entry.tag} type="button" title={detail(entry)} aria-pressed={active === entry}
            style={{ border: "1px solid var(--border, #ccc)", borderRadius: 999, padding: "2px 10px", cursor: "pointer", ...(active === entry ? { borderColor: "#2563eb", boxShadow: "0 0 0 1px #2563eb" } : {}) }}
            onClick={() => highlight.set(active === entry ? null : { docId, ids: entry.lit, source: `tag:${entry.tag}` })}>
            #{entry.tag} <span style={muted}>{entry.total}</span>
          </button>
        ))}
        {active && !drawn.has(active.tag) ? <em style={{ ...muted, width: "100%" }}>{t("tags.notInGraph")}</em> : null}
      </div>
    );
  };

  const offPanel = ctx.contribute({ id: "tags", surface: "bottomPanel", component: TagsPanel, title: ctx.i18n.t("tags.title"), order: 60 });
  return () => { offPanel(); highlight.set(null); };
}
