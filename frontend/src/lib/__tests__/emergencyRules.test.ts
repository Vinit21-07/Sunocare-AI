import { describe, expect, it } from "vitest";
import { evaluateEmergencyWarning } from "../emergencyRules";

describe("evaluateEmergencyWarning", () => {
  it("triggers on emergency symptom chips, severity >= 8, or unnegated phrases", () => {
    expect(evaluateEmergencyWarning({ symptoms: ["chest_pain"] })).toBe(true);
    expect(evaluateEmergencyWarning({ severity: 9 })).toBe(true);
    expect(evaluateEmergencyWarning({ text: "Severe headache and heavy bleeding" })).toBe(true);
    expect(evaluateEmergencyWarning({ text: "सीने में दर्द है" })).toBe(true);
  });

  it("does not trigger when the emergency phrase is negated", () => {
    expect(evaluateEmergencyWarning({ text: "I have fever with no chest pain." })).toBe(false);
    expect(evaluateEmergencyWarning({ text: "Not breathless, without bleeding" })).toBe(false);
    expect(evaluateEmergencyWarning({ text: "छातीत दुखत नाही" })).toBe(false);
  });
});
