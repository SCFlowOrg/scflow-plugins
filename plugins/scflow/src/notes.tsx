/**
 * Notes panel: lists every note of the document, or those of the selected
 * elements (graph, tables or type palette), searches them, keeps on demand
 * those of the current graph, highlights the element of a note on the graph,
 * adds notes about the document, edits the notes of elements through the scflow
 * note actions and toggles their display in the document's graph. With an actor
 * selected, a box also lists the notes of what is inside it. Writes go through
 * handlers, so each one is a single undo step.
 */
import { useEffect, useState } from "react";
import type { AppSelection, PluginContext } from "@app/kernel/plugin-api";
import type { CorePluginApi } from "document-runtime-core";
import { actorMarks, ANNOTABLE, drawnAs, graphTargetOf, interiorOf, listNotes, projectEdges, projectNodes, shownNoteAligns, type ListedNote } from "scflow-graph-core";
import { highlight } from "./highlight";
import { activeGraph } from "./graphViews";
import { executeModelAction } from "../../../packages/scflow-graph-core/modelActions";

const PALETTE_SCOPE = "panel:scflow.type_palette";

interface Picked {
  docId: string;
  /** The selected elements. */
  ids: string[];
  /** The actors and routes among them, whose inside can be listed too. */
  holders: string[];
  /** The element a new note annotates: the selected one, when there is exactly one. */
  addTo?: string;
}

type Payload = { docId?: string; entity?: string; note?: string; title?: Record<string, string>; content?: Record<string, string>; show?: boolean; align?: "left" | "center" | "right" };

function pickedOf(entries: readonly AppSelection[]): Picked | null {
  let docId: string | undefined;
  let single = true;
  const ids: string[] = [];
  const holders: string[] = [];
  // A compound selection names one element by several schemas, the first of `ANNOTABLE` being the element itself.
  for (const schema of ANNOTABLE) {
    const entry = entries.find((e) => e.kind === `core-plugin:${schema}` && e.ids.length > 0);
    const doc = (entry?.context as { docId?: unknown } | undefined)?.docId;
    if (!entry || typeof doc !== "string") continue;
    docId ??= doc;
    if (entry.ids.length > 1) single = false;
    ids.push(...entry.ids);
    if (schema === "actor" || schema === "route") holders.push(...entry.ids);
  }
  return docId && ids.length ? { docId, ids, holders, ...(single ? { addTo: ids[0]! } : {}) } : null;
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
  ctx.registerHandler<Payload>("scflow/notes.addDocumentNote", async ({ payload }) => {
    if (payload?.docId && payload.title && payload.content) await act(payload.docId, "scflow/add_document_note", { title: payload.title, content: payload.content });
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
  let current: Picked | null = null;
  const listeners = new Set<() => void>();
  const update = () => {
    const tabEntries = ctx.selection.currentAll.get();
    const paletteEntries = ctx.selection.getAll(PALETTE_SCOPE);
    const tabKey = JSON.stringify(tabEntries.map((e) => [e.kind, e.ids]));
    const paletteKey = JSON.stringify(paletteEntries.map((e) => [e.kind, e.ids]));
    let next = current;
    if (paletteKey !== lastPalette && paletteEntries.length) next = pickedOf(paletteEntries);
    // A cleared selection falls back to what the palette still marks: every note shows again.
    else if (tabKey !== lastTab) next = tabKey === paletteKey ? null : pickedOf(tabEntries);
    else if (!tabEntries.length && !paletteEntries.length) next = null;
    lastTab = tabKey;
    lastPalette = paletteKey;
    if (JSON.stringify(next) !== JSON.stringify(current)) {
      current = next;
      highlight.set(null);
      listeners.forEach((l) => l());
    }
  };
  const offSelection = ctx.selection.subscribe(update);
  const offTab = ctx.selection.currentAll.subscribe(update);

  const usePicked = (): { picked: Picked | null; activeDocId: string | undefined } => {
    const read = () => ({ picked: current, activeDocId: docs?.model.get().activeDocId ?? undefined });
    const [state, setState] = useState(read);
    useEffect(() => {
      const l = () => setState((was) => {
        const next = read();
        return was.picked === next.picked && was.activeDocId === next.activeDocId ? was : next;
      });
      listeners.add(l);
      const off = docs?.model.subscribe(l);
      l();
      return () => { listeners.delete(l); off?.(); };
    }, []);
    return state;
  };

  // The bottom panel is wide and low: cards sit side by side and wrap.
  const box = { padding: 8, display: "flex", flexWrap: "wrap", alignItems: "flex-start", gap: 8, fontSize: 13 } as const;
  const card = { width: 320, maxWidth: "100%", border: "1px solid var(--border, #ccc)", borderRadius: 6, padding: 8, display: "flex", flexDirection: "column", gap: 6 } as const;
  const area = { width: "100%", minHeight: 70, font: "inherit", padding: 4, background: "transparent", color: "inherit", border: "1px solid var(--border, #ccc)", borderRadius: 4 } as const;
  const row = { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" } as const;
  const muted = { opacity: 0.6 } as const;
  const toolButton = { padding: "2px 10px", borderRadius: 4, border: "1px solid var(--border, #ccc)" } as const;

  const NotesPanel = () => {
    // useT() only subscribes to locale changes; plugin messages resolve through ctx.i18n.t.
    ctx.hooks.useT();
    const t = (key: string) => ctx.i18n.t(key);
    const language = ctx.i18n.locale;
    const { picked, activeDocId } = usePicked();
    const docId = picked?.docId ?? activeDocId;
    const [notes, setNotes] = useState<ListedNote[]>([]);
    const [shown, setShown] = useState<Map<string, "left" | "center" | "right">>(new Map());
    /** Notes the graph can show as annotations, and notes whose element it draws. */
    const [placeable, setPlaceable] = useState<Set<string>>(new Set());
    const [drawn, setDrawn] = useState<Set<string>>(new Set());
    const [editing, setEditing] = useState<string | null>(null);
    const [draft, setDraft] = useState("");
    const [titleDraft, setTitleDraft] = useState("");
    const [search, setSearch] = useState("");
    const [inGraph, setInGraph] = useState(false);
    const [all, setAll] = useState(false);
    const [inside, setInside] = useState(false);
    const [source, setSource] = useState(highlight.get()?.source);
    const lit = source?.startsWith("note:") ? source.slice(5) : null;
    const restricted = !!picked && !all;
    const pickedKey = picked?.ids.join();

    useEffect(() => { setAll(false); setEditing(null); }, [docId, pickedKey]);
    useEffect(() => highlight.subscribe(() => setSource(highlight.get()?.source)), []);

    useEffect(() => {
      if (!docId) { setNotes([]); return; }
      let alive = true;
      const load = async (attempt = 0): Promise<void> => {
        if (!core.isOpen(docId)) { setNotes([]); return; }
        try {
          const locator = core.locatorOf(docId);
          const entities = restricted ? [...picked!.ids, ...(inside && picked!.holders.length ? await interiorOf(core.mcl, locator, picked!.holders) : [])] : undefined;
          const rows = await listNotes(core.mcl, locator, language, { ...(entities ? { entities } : {}), search });
          const graphId = await activeGraph(core, docs, locator, ctx.views);
          const visible = graphId ? await shownNoteAligns(core.mcl, locator, graphId) : new Map<string, "left" | "center" | "right">();
          const boxes = graphId ? await projectNodes(core.mcl, locator, graphId, "en") : [];
          const edges = graphId ? await projectEdges(core.mcl, locator, graphId, "en", boxes) : [];
          // The graph of an actor or a route draws sources and demands as marks.
          const nodes = graphId ? [...boxes, ...(await actorMarks(core.mcl, locator, graphId, boxes, "en", edges)).nodes] : [];
          const targets = new Set<string>();
          const lighted = new Set<string>();
          for (const note of rows) {
            if (!note.entity) continue;
            if (graphId && await graphTargetOf(core.mcl, locator, graphId, note.entity, { nodes, edges })) targets.add(note.id);
            if (drawnAs(note.entity, nodes, edges).length) lighted.add(note.id);
          }
          if (!alive) return;
          setNotes(rows);
          setShown(visible);
          setPlaceable(targets);
          setDrawn(lighted);
        } catch {
          // Reads can be refused while a transaction is prepared.
          if (alive && attempt < 5) setTimeout(() => void load(attempt + 1), 80 * (attempt + 1));
          else if (alive) setNotes([]);
        }
      };
      void load();
      const off = core.onChange(docId, () => void load());
      const offViews = docs?.model.subscribe(() => void load());
      const reload = () => void load();
      reloaders.add(reload);
      return () => { alive = false; off(); offViews?.(); reloaders.delete(reload); };
    }, [docId, pickedKey, restricted, inside, search, language]);

    if (!docId) return <div style={{ ...box, ...muted }}>{t("notes.noDocument")}</div>;

    // The origin makes the event open a transaction, hence an undo step.
    const write = (event: string, payload: Payload) => ctx.emit(event, payload, { origin: "ui" });

    const commit = (note: ListedNote | null) => {
      const text = draft.trim();
      if (!text) return;
      const content = { [language]: text };
      if (note) write("scflow/notes.update", { docId, note: note.id, content });
      else if (picked?.addTo) write("scflow/notes.add", { docId, entity: picked.addTo, content });
      setEditing(null);
      setDraft("");
    };

    const commitDocumentNote = () => {
      const title = titleDraft.trim();
      const text = draft.trim();
      if (!title || !text) return;
      write("scflow/notes.addDocumentNote", { docId, title: { [language]: title }, content: { [language]: text } });
      // A selection or the graph filter would hide the new note.
      setAll(true);
      setInGraph(false);
      setEditing(null);
      setTitleDraft("");
      setDraft("");
    };

    const documentEditor = () => {
      const keys = (e: { key: string; metaKey: boolean; ctrlKey: boolean; stopPropagation: () => void }) => {
        e.stopPropagation();
        if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commitDocumentNote();
        if (e.key === "Escape") setEditing(null);
      };
      return (
        <div style={card}>
          <input type="text" style={{ ...area, minHeight: 0 }} autoFocus value={titleDraft} placeholder={t("notes.titlePlaceholder")} aria-label={t("notes.titlePlaceholder")}
            onChange={(e) => setTitleDraft(e.target.value)} onKeyDown={keys} />
          <textarea style={area} value={draft} placeholder={t("notes.placeholder")} onChange={(e) => setDraft(e.target.value)} onKeyDown={keys} />
          <div style={row}>
            <button type="button" disabled={!titleDraft.trim() || !draft.trim()} onClick={commitDocumentNote}>{t("notes.save")}</button>
            <button type="button" onClick={() => setEditing(null)}>{t("notes.cancel")}</button>
          </div>
        </div>
      );
    };

    const editor = (note: ListedNote | null) => (
      <div style={card}>
        <textarea style={area} autoFocus value={draft} placeholder={t("notes.placeholder")} onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => { e.stopPropagation(); if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) commit(note); if (e.key === "Escape") setEditing(null); }} />
        <div style={row}>
          <button type="button" onClick={() => commit(note)}>{t("notes.save")}</button>
          <button type="button" onClick={() => setEditing(null)}>{t("notes.cancel")}</button>
        </div>
      </div>
    );

    const locate = (note: ListedNote) => {
      highlight.set(lit === note.id || !note.entity ? null : { docId, ids: [note.entity], source: `note:${note.id}` });
    };

    const heading = (note: ListedNote) => [note.kind === "document" ? t("notes.document") : t(`notes.kind.${note.kind}`), note.name].filter(Boolean).join(" : ");

    const viewCard = (note: ListedNote) => (
      <div key={note.id} style={{ ...card, ...(lit === note.id ? { borderColor: "#2563eb", boxShadow: "0 0 0 1px #2563eb" } : {}) }}>
        <div style={{ cursor: note.entity ? "pointer" : "default", display: "flex", flexDirection: "column", gap: 4 }} onClick={() => locate(note)}>
          <strong style={{ fontSize: 12 }}>{heading(note)}</strong>
          <div style={{ whiteSpace: "pre-wrap" }}>{pick(note.content, language)}</div>
          {lit === note.id && !drawn.has(note.id) ? <em style={muted}>{t("notes.notInGraph")}</em> : null}
        </div>
        {note.entity ? (
          <div style={row}>
            <label style={{ ...row, ...(placeable.has(note.id) ? {} : muted) }} title={placeable.has(note.id) ? undefined : t("notes.notInGraph")}>
              <input type="checkbox" disabled={!placeable.has(note.id)} checked={shown.has(note.id)}
                onChange={(e) => write("scflow/notes.showInGraph", { docId, note: note.id, show: e.target.checked })} />
              {t("notes.showInGraph")}
            </label>
            {shown.has(note.id) ? (["left", "center", "right"] as const).map((align) => (
              <button key={align} type="button" title={t(`notes.align.${align}`)} aria-pressed={shown.get(note.id) === align}
                style={{ padding: "0 6px", borderRadius: 4, border: "1px solid currentColor", ...(shown.get(note.id) === align ? { background: "#2563eb", borderColor: "#2563eb", color: "#fff", fontWeight: 700 } : { opacity: 0.6 }) }}
                onClick={() => write("scflow/notes.align", { docId, note: note.id, align })}>
                {align === "left" ? "⇤" : align === "center" ? "↔" : "⇥"}
              </button>
            )) : null}
            <button type="button" style={{ marginLeft: "auto" }} onClick={() => { setEditing(note.id); setDraft(pick(note.content, language)); }}>{t("notes.edit")}</button>
            <button type="button" onClick={() => write("scflow/notes.remove", { docId, note: note.id })}>{t("notes.delete")}</button>
          </div>
        ) : null}
      </div>
    );

    // A lane is not a node: a note on a scope is placeable without being drawn.
    const visibleNotes = inGraph ? notes.filter((note) => drawn.has(note.id) || placeable.has(note.id)) : notes;

    return (
      <div style={box}>
        <div style={{ ...row, width: "100%" }}>
          <input type="search" value={search} placeholder={t("notes.search")} aria-label={t("notes.search")} style={{ ...area, width: 260, minHeight: 0 }}
            onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => e.stopPropagation()} />
          <label style={row}>
            <input type="checkbox" checked={inGraph} onChange={(e) => setInGraph(e.target.checked)} />
            {t("notes.currentGraph")}
          </label>
          {picked ? <button type="button" style={toolButton} onClick={() => setAll(!all)}>{t(all ? "notes.showSelected" : "notes.showAll")}</button> : null}
          {restricted && picked!.holders.length ? (
            <label style={row}>
              <input type="checkbox" checked={inside} onChange={(e) => setInside(e.target.checked)} />
              {t("notes.inside")}
            </label>
          ) : null}
          {picked?.addTo && editing !== "new" ? <button type="button" style={toolButton} onClick={() => { setEditing("new"); setDraft(""); }}>{t("notes.add")}</button> : null}
          {editing !== "newDocument" ? <button type="button" style={toolButton} onClick={() => { setEditing("newDocument"); setTitleDraft(""); setDraft(""); }}>{t("notes.addDocument")}</button> : null}
        </div>
        {editing === "new" ? editor(null) : null}
        {editing === "newDocument" ? documentEditor() : null}
        {visibleNotes.length === 0 && editing !== "new" && editing !== "newDocument" ? <div style={muted}>{t(search.trim() ? "notes.noMatch" : "notes.none")}</div> : null}
        {visibleNotes.map((note) => editing === note.id ? <div key={note.id}>{editor(note)}</div> : viewCard(note))}
      </div>
    );
  };

  const offPanel = ctx.contribute({ id: "notes", surface: "bottomPanel", component: NotesPanel, title: ctx.i18n.t("notes.title"), order: 50 });
  return () => { offPanel(); offSelection(); offTab(); highlight.set(null); };
}
