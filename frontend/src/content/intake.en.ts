export interface IntakeLabelSet {
  sections: string[];
  skip: string;
  notSure: string;
  preferNotToSay: string;
  saveAndSendNow: string;
  emergencyBanner: string;
  conditions: Array<{ key: string; label: string }>;
  familyConditions: Array<{ key: string; label: string }>;
  fileKinds: Array<{ key: string; label: string }>;
  adviceLabels: Record<string, string>;
}

export const intakeEn: IntakeLabelSet = {
  sections: [
    "1. Problem",
    "2. About you",
    "3. About this problem",
    "4. Health history",
    "5. Medicines & allergies",
    "6. Reports & readings",
  ],
  skip: "Skip",
  notSure: "Not sure",
  preferNotToSay: "Prefer not to say",
  saveAndSendNow: "Save and send now",
  emergencyBanner:
    "This may need urgent help. Please call 112 or go to the nearest hospital now. You can still send this form.",
  conditions: [
    { key: "diabetes", label: "Diabetes" },
    { key: "high_bp", label: "High blood pressure" },
    { key: "heart_disease", label: "Heart disease" },
    { key: "asthma_lung", label: "Asthma or lung disease" },
    { key: "thyroid", label: "Thyroid" },
    { key: "kidney_disease", label: "Kidney disease" },
    { key: "liver_disease", label: "Liver disease" },
    { key: "tb", label: "TB (Tuberculosis)" },
    { key: "epilepsy", label: "Epilepsy / fits" },
    { key: "cancer", label: "Cancer" },
    { key: "stroke", label: "Stroke" },
    { key: "mental_health", label: "Mental health condition" },
  ],
  familyConditions: [
    { key: "diabetes", label: "Diabetes" },
    { key: "heart_disease", label: "Heart disease" },
    { key: "high_bp", label: "High BP" },
    { key: "cancer", label: "Cancer" },
  ],
  fileKinds: [
    { key: "blood_test", label: "Blood test" },
    { key: "xray_scan", label: "X-ray / scan" },
    { key: "old_prescription", label: "Old prescription" },
    { key: "discharge_summary", label: "Discharge summary" },
    { key: "medicine_photo", label: "Medicine photo" },
    { key: "skin_body_photo", label: "Skin / body photo" },
    { key: "other", label: "Other" },
  ],
  adviceLabels: {
    come_now: "The doctor suggests: come in today",
    visit_within_2_3_days: "The doctor suggests: visit within 2–3 days",
    routine: "The doctor suggests: routine follow-up",
    emergency_go_now: "The doctor suggests: go to emergency / hospital now",
    not_selected: "Doctor note attached",
  },
};
