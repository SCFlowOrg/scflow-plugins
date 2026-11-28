import { describe, expect, test } from "bun:test";
import { referencesOf } from "names-core";
import { displayLanguages } from "../plugins/core-plugin/src/localizedValue";

const scopes = { "scflow.actor_type": ["parent"] };
const rows = {
  "scflow.actor_type": [
    { id: "t1", name: { en: "Plant", fr: "Usine" } },
    { id: "t2", name: { en: "Warehouse", fr: "Entrepôt" } },
    { id: "t3", name: { en: "Line", fr: "Ligne" }, parent: "t1" },
    { id: "t4", name: { en: "Line", fr: "Chaîne" }, parent: "t2" },
  ],
};
const references = (order: readonly string[]) => Object.fromEntries([...referencesOf(rows, scopes, order)].map(([id, r]) => [id, r.reference]));

describe("references of localized names", () => {
  test("follow the language order given, and change with it", () => {
    expect(references(displayLanguages("fr", ["fr", "en"]))).toEqual({ t1: "Usine", t2: "Entrepôt", t3: "Ligne", t4: "Chaîne" });
    expect(references(displayLanguages("en", ["fr", "en"]))).toMatchObject({ t1: "Plant", t2: "Warehouse" });
  });
  test("are composed only to tell homonyms apart in that language", () => {
    expect(references(["en"])).toMatchObject({ t3: "Plant / Line", t4: "Warehouse / Line" });
    expect(references(["fr"])).toMatchObject({ t3: "Ligne", t4: "Chaîne" });
  });
  test("read the source language when the interface one is not declared", () => {
    expect(references(displayLanguages("en", ["fr"]))).toMatchObject({ t1: "Usine" });
  });
  test("read en first when no order is given", () => {
    expect(referencesOf(rows, scopes).get("t1")?.reference).toBe("Plant");
  });
});
