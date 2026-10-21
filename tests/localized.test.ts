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
