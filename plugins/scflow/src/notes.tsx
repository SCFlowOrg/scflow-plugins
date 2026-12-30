/**
 * Notes panel: lists the notes of the selected entity (graph, tables or type
 * palette), edits them through the scflow note actions and toggles their
 * display in the document's graph. Writes go through handlers, so each one is
 * a single undo step.
 */
import { useEffect, useState } from "react";
import type { AppSelection, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { graphTargetOf, shownNoteAligns } from "scflow-graph-core";
import { activeGraph } from "./graphViews";
import { executeModelAction } from "../../../packages/scflow-graph-core/modelActions";

/** Schemas extending `annotable`, in the order a compound selection is searched. */
const ANNOTABLE = ["flow", "actor", "held_item", "transformation", "transformation_line", "item", "scope", "actor_type", "item_type", "transformation_type"];
const PALETTE_SCOPE = "panel:scflow.type_palette";

interface Entity { docId: string; id: string }
interface NoteRow { id: string; content: Record<string, string> }

type Payload = { docId?: string; entity?: string; note?: string; content?: Record<string, string>; show?: boolean; align?: "left" | "center" | "right" };

function entityOf(entries: readonly AppSelection[]): Entity | null {
  for (const schema of ANNOTABLE) {
    const entry = entries.find((e) => e.kind === `core-plugin:${schema}` && e.ids.length > 0);
    const docId = (entry?.context as { docId?: unknown } | undefined)?.docId;
    if (entry && typeof docId === "string") return { docId, id: entry.ids[0]! };
  }
  return null;
}

const pick = (map: Record<string, string>, language: string) =>
  map[language] || map.en || Object.values(map).find((v) => v) || "";

export function registerNotes(ctx: PluginContext, core: CorePluginApi): () => void {
  const docs = ctx.useApi("documents");
  // ---- writes: handlers, one transaction each ------------------------------
  // The open panels reload after each write: the document change notification
  // does not reach them for note records, so the list would stay stale.
  const reloaders = new Set<() => void>();
  const reloadSoon = () => { setTimeout(() => reloaders.forEach((reload) => reload()), 0); };
  const act = async (docId: string, id: string, params: Record<string, unknown>) => {
    await executeModelAction(core.mcl, core.locatorOf(docId), id, params);
    reloadSoon();
  };
  ctx.registerHandler<Payload>("scflow/notes.add", async ({ payload }) => {
    if (payload?.docId && payload.entity && payload.content) await act(payload.docId, "scflow/add_note", { annotated: payload.entity, content: payload.content });
  });
  ctx.registerHandler<Payload>("scflow/notes.update", async ({ payload }) => {
    if (payload?.docId && payload.note && payload.content) await act(payload.docId, "scflow/update_note", { id: payload.note, content: payload.content });
  });
  ctx.registerHandler<Payload>("scflow/notes.remove", async ({ payload }) => {
    if (payload?.docId && payload.note) await act(payload.docId, "scflow/remove_note", { id: payload.note });
  });
  ctx.registerHandler<Payload>("scflow/notes.showInGraph", async ({ payload }) => {
    if (!payload?.docId || !payload.note) return;
    const locator = core.locatorOf(payload.docId);
    const graphId = await activeGraph(core, docs, locator, ctx.views);
    if (!graphId) return;
    await executeModelAction(core.mcl, locator, payload.show ? "graph/show_note_annotation" : "graph/hide_note_annotation", { graph: graphId, note: payload.note });
    ctx.emit("scflow/graph.refresh", { docId: payload.docId });
    reloadSoon();
  });

  ctx.registerHandler<Payload>("scflow/notes.align", async ({ payload }) => {
    if (!payload?.docId || !payload.note || !payload.align) return;
    const locator = core.locatorOf(payload.docId);
    const graphId = await activeGraph(core, docs, locator, ctx.views);
    if (graphId) await executeModelAction(core.mcl, locator, "graph/place_note_annotation", { graph: graphId, note: payload.note, align: payload.align });
    ctx.emit("scflow/graph.refresh", { docId: payload.docId });
    reloadSoon();
  });

  // ---- selection: the most recently changed source (tab or palette) wins ----
  let lastTab = "";
  let lastPalette = "";
  let current: Entity | null = null;
  const listeners = new Set<() => void>();
  const update = () => {
    const tabEntries = ctx.selection.currentAll.get();
    const paletteEntries = ctx.selection.getAll(PALETTE_SCOPE);
    const tabKey = JSON.stringify(tabEntries.map((e) => [e.kind, e.ids]));
    const paletteKey = JSON.stringify(paletteEntries.map((e) => [e.kind, e.ids]));
    let next = current;
    if (paletteKey !== lastPalette && paletteEntries.length) next = entityOf(paletteEntries);
    else if (tabKey !== lastTab) next = entityOf(tabEntries) ?? (paletteEntries.length && !tabEntries.length ? entityOf(paletteEntries) : null);
    else if (!tabEntries.length && !paletteEntries.length) next = null;
    lastTab = tabKey;
    lastPalette = paletteKey;
    if (next?.id !== current?.id || next?.docId !== current?.docId) {
      current = next;
      listeners.forEach((l) => l());
    }
  };
  const offSelection = ctx.selection.subscribe(update);
  const offTab = ctx.selection.currentAll.subscribe(update);

  const useEntity = (): Entity | null => {
    const [entity, setEntity] = useState(current);
    useEffect(() => {
      const l = () => setEntity(current);
      listeners.add(l);
      l();
      return () => void listeners.delete(l);
    }, []);
    return entity;
  };

  // The bottom panel is wide and low: cards sit side by side and wrap.
  const box = { padding: 8, display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 8, fontSize: 13 } as const;
  const card = { width: 320, maxWidth: "100%", border: "1px solid var(--border, #ccc)", borderRadius: 6, padding: 8, display: "flex", flexDirection: "column", gap: 6 } as const;
  const area = { width: "100%", minHeight: 70, font: "inherit", padding: 4, background: "transparent", color: "inherit", border: "1px solid var(--border, #ccc)", borderRadius: 4 } as const;
  const row = { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } as const;
  const muted = { opacity: 0.6 } as const;

  const NotesPanel = () => {
    // useT() only subscribes to locale changes; plugin messages resolve through ctx.i18n.t.
    ctx.hooks.useT();
    const t = (key: string) => ctx.i18n.t(key);
    const language = ctx.i18n.locale;
    const entity = useEntity();
    const [notes, setNotes] = useState<NoteRow[]>([]);
    const [shown, setShown] = useState<Map<string, "left" | "center" | "right">>(new Map());
    const [inGraph, setInGraph] = useState(false);
    const [editing, setEditing] = useState<string | null>(null);
    const [draft, setDraft] = useState("");

    useEffect(() => {
      if (!entity) { setNotes([]); return; }
      let alive = true;
      const load = async (attempt = 0): Promise<void> => {
        if (!core.isOpen(entity.docId)) return;
        try {
          const locator = core.locatorOf(entity.docId);
          const rows = await executeModelAction<NoteRow[]>(core.mcl, locator, "scflow/find_notes", { entity: entity.id });
          const graphId = await activeGraph(core, docs, locator, ctx.views);
          const visible = graphId ? await shownNoteAligns(core.mcl, locator, graphId) : new Map<string, "left" | "center" | "right">();
          const target = graphId ? await graphTargetOf(core.mcl, locator, graphId, entity.id) : null;
          if (!alive) return;
          setNotes(rows);
          setShown(visible);
          setInGraph(!!target);
        } catch {
          // Reads can be refused while a transaction is prepared, or the entity was deleted.
          if (alive && attempt < 5) setTimeout(() => void load(attempt + 1), 80 * (attempt + 1));
          else if (alive) setNotes([]);
        }
      };
      void load();
      const off = core.onChange(entity.docId, () => void load());
      const offViews = docs?.model.subscribe(() => void load());
      const reload = () => void load();
      reloaders.add(reload);
      return () => { alive = false; off(); offViews?.(); reloaders.delete(reload); };
    }, [entity?.docId, entity?.id]);

    if (!entity) return <div style={{ ...box, ...muted }}>{t("notes.empty")}</div>;

    const commit = (note: NoteRow | null) => {
      const text = draft.trim();
      if (!text) return;
      const content = { [language]: text };
      if (note) ctx.emit("scflow/notes.update", { docId: entity.docId, note: note.id, content });
      else ctx.emit("scflow/notes.add", { docId: entity.docId, entity: entity.id, content });
      setEditing(null);
      setDraft("");
    };

    const editor = (note: NoteRow | null) => (
      <div style={card}>
        <textarea style={area} autoFocus value={draft} placeholder={t("notes.placeholder")} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit(note); if (e.key === "Escape") setEditing(null); }} />
        <div style={row}>
          <button type="button" onClick={() => commit(note)}>{t("notes.save")}</button>
          <button type="button" onClick={() => setEditing(null)}>{t("notes.cancel")}</button>
        </div>
      </div>
    );

    return (
      <div style={box}>
        {notes.length === 0 && editing !== "new" ? <div style={muted}>{t("notes.none")}</div> : null}
        {notes.map((note) => editing === note.id ? <div key={note.id}>{editor(note)}</div> : (
          <div key={note.id} style={card}>
            <div style={{ whiteSpace: "pre-wrap", cursor: "text" }} onClick={() => { setEditing(note.id); setDraft(pick(note.content, language)); }}>
              {pick(note.content, language)}
            </div>
            <div style={row}>
              <label style={{ ...row, ...(inGraph ? {} : muted) }} title={inGraph ? undefined : t("notes.notInGraph")}>
                <input type="checkbox" disabled={!inGraph} checked={shown.has(note.id)}
                  onChange={(e) => ctx.emit("scflow/notes.showInGraph", { docId: entity.docId, note: note.id, show: e.target.checked })} />
                {t("notes.showInGraph")}
              </label>
              {shown.has(note.id) ? (["left", "center", "right"] as const).map((align) => (
                <button key={align} type="button" title={t(`notes.align.${align}`)} aria-pressed={shown.get(note.id) === align}
                  style={{ padding: "0 6px", borderRadius: 4, border: "1px solid currentColor", ...(shown.get(note.id) === align ? { background: "#2563eb", borderColor: "#2563eb", color: "#fff", fontWeight: 700 } : { opacity: 0.6 }) }}
                  onClick={() => ctx.emit("scflow/notes.align", { docId: entity.docId, note: note.id, align })}>
                  {align === "left" ? "⇤" : align === "center" ? "↔" : "⇥"}
                </button>
              )) : null}
              <button type="button" style={{ marginLeft: "auto" }} onClick={() => ctx.emit("scflow/notes.remove", { docId: entity.docId, note: note.id })}>
                {t("notes.delete")}
              </button>
            </div>
          </div>
        ))}
        {editing === "new" ? editor(null) : (
          <button type="button" onClick={() => { setEditing("new"); setDraft(""); }}>{t("notes.add")}</button>
        )}
      </div>
    );
  };

  const offPanel = ctx.contribute({ id: "notes", surface: "bottomPanel", component: NotesPanel, title: ctx.i18n.t("notes.title"), order: 50 });
  return () => { offPanel(); offSelection(); offTab(); };
}
