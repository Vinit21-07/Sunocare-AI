import { describe, expect, it } from "vitest";
import { patientEn } from "./patient.en";
import { patientHi } from "./patient.hi";
import { patientMr } from "./patient.mr";
import {
  findMissingPatientTranslationKeys,
  getDictionaryModuleCount,
  getPatientLanguageDirection,
  getPatientStrings,
  isPatientTtsSupported,
  patientLanguageOptions,
} from "./patientLanguage";

function leafPaths(value: unknown, prefix = ""): string[] {
  if (!value || typeof value !== "object") return [prefix];
  return Object.entries(value).flatMap(([key, nested]) => leafPaths(nested, prefix ? `${prefix}.${key}` : key));
}

function emptyValues(value: unknown, prefix = ""): string[] {
  if (typeof value === "string") return value.trim() ? [] : [prefix];
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, nested]) => emptyValues(nested, prefix ? `${prefix}.${key}` : key));
}

describe("patient language dictionaries", () => {
  it("keeps Hindi and Marathi translation keys aligned with English", () => {
    const expected = leafPaths(patientEn).sort();
    expect(leafPaths(patientHi).sort()).toEqual(expected);
    expect(leafPaths(patientMr).sort()).toEqual(expected);
  });

  it("returns complete patient strings with English fallback and has one dictionary per language", () => {
    expect(patientLanguageOptions).toHaveLength(23);
    expect(getDictionaryModuleCount()).toBe(23);
    for (const { code } of patientLanguageOptions) {
      expect(leafPaths(getPatientStrings(code)).sort()).toEqual(leafPaths(patientEn).sort());
      expect(emptyValues(getPatientStrings(code))).toEqual([]);
    }
  });

  it("detects missing translation keys and falls back to English", () => {
    const mai = getPatientStrings("mai-IN");
    expect(findMissingPatientTranslationKeys({ language: { chooseTitle: "चुनू" } })).toContain("layout.emergency");
    expect(mai.language.chooseTitle).not.toBe(patientEn.language.chooseTitle);
    expect(mai.dashboard.title).toBe(patientEn.dashboard.title);
    expect(patientLanguageOptions.filter(({ beta }) => beta)).toHaveLength(20);
  });

  it("exposes per-language TTS support and RTL direction", () => {
    expect(patientLanguageOptions.filter(({ code }) => isPatientTtsSupported(code))).toHaveLength(11);
    expect(getPatientLanguageDirection("ur-IN")).toBe("rtl");
    expect(getPatientLanguageDirection("hi-IN")).toBe("ltr");
  });

  it("does not leave English, Hindi, or Marathi dictionary values empty", () => {
    expect(emptyValues(patientEn)).toEqual([]);
    expect(emptyValues(patientHi)).toEqual([]);
    expect(emptyValues(patientMr)).toEqual([]);
  });
});
