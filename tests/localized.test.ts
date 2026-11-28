import { describe, expect, test } from "bun:test";
import { resolveLocalized, setLocalized } from "../plugins/core-plugin/src/localizedValue";

describe("localized values", () => {
  test("shows the current language", () => {
    expect(resolveLocalized({ en: "Oak", fr: "Chêne" }, "fr")).toEqual({ text: "Chêne", language: "fr", isFallback: false });
  });
  test("falls back to en, then to the first language", () => {
    expect(resolveLocalized({ en: "Oak", de: "Eiche" }, "fr")).toEqual({ text: "Oak", language: "en", isFallback: true });
    expect(resolveLocalized({ de: "Eiche" }, "fr")).toEqual({ text: "Eiche", language: "de", isFallback: true });
    expect(resolveLocalized({}, "fr").text).toBe("");
  });
  test("editing one language keeps the others", () => {
    expect(setLocalized({ en: "Oak", de: "Eiche" }, "fr", "Chêne")).toEqual({ en: "Oak", de: "Eiche", fr: "Chêne" });
    expect(setLocalized({ en: "Oak", fr: "Chêne" }, "fr", "")).toEqual({ en: "Oak" });
  });
});

import { displayLanguages, editorLanguages, otherLanguages, resolveIn } from "../plugins/core-plugin/src/localizedValue";

describe("document languages in localized editors", () => {
  test("the interface language is shown when the document declares it, else the source language", () => {
    expect(displayLanguages("en", ["fr", "en"])).toEqual(["en", "fr"]);
    expect(displayLanguages("de", ["fr", "en"])).toEqual(["fr", "en"]);
    expect(displayLanguages("fr-ch", ["fr", "en"])).toEqual(["fr", "en"]);
    expect(resolveIn({ en: "Oak", fr: "Chêne" }, displayLanguages("de", ["fr", "en"]))).toEqual({ text: "Chêne", language: "fr", isFallback: false });
  });
  test("a text in an undeclared interface language is not shown first", () => {
    expect(resolveIn({ en: "Oak", fr: "Chêne" }, displayLanguages("en", ["fr"])).text).toBe("Chêne");
  });
  test("without a list, the interface language then the fallback", () => {
    expect(displayLanguages("fr", [])).toEqual(["fr", "en"]);
    expect(displayLanguages("fr", [], "de")).toEqual(["fr", "de"]);
    expect(resolveIn({ de: "Eiche", it: "Quercia" }, displayLanguages("fr", []))).toEqual({ text: "Eiche", language: "de", isFallback: true });
  });
  test("the fallback of the configuration drops when a list exists", () => {
    expect(displayLanguages("it", ["fr"], "en")).toEqual(["fr"]);
  });
  test("a French-only document shows no English field", () => {
    expect(editorLanguages("fr", ["fr"], { en: "Oak", fr: "Chêne" })).toEqual(["fr"]);
    expect(editorLanguages("en", ["fr", "de"], {})).toEqual(["fr", "de"]);
  });
  test("an empty list keeps the previous editor", () => {
    expect(editorLanguages("fr", [], { it: "Quercia" })).toEqual(["fr", "en", "it"]);
  });
  test("texts outside the list are other languages", () => {
    expect(otherLanguages(["fr"], { fr: "Chêne", "fr-fr": "Chene", en: "Oak" })).toEqual(["fr-fr", "en"]);
    expect(otherLanguages([], { en: "Oak" })).toEqual([]);
  });
});
