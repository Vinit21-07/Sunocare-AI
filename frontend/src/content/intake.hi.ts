// Machine-assisted wording. Needs review by a native speaker and a clinician before real use.
import type { IntakeLabelSet } from "./intake.en";

export const intakeHi: IntakeLabelSet = {
  sections: [
    "१. समस्या",
    "२. आपके बारे में",
    "३. इस समस्या के बारे में",
    "४. स्वास्थ्य इतिहास",
    "५. दवाइयाँ और एलर्जी",
    "६. रिपोर्ट और रीडिंग",
  ],
  skip: "छोड़ें (Skip)",
  notSure: "पक्का नहीं",
  preferNotToSay: "नहीं बताना चाहते",
  saveAndSendNow: "सहेजें और अभी भेजें",
  emergencyBanner:
    "इसके लिए तुरंत मदद की ज़रूरत हो सकती है। कृपया अभी 112 पर कॉल करें या नजदीकी अस्पताल जाएँ। आप यह फ़ॉर्म भेज सकते हैं।",
  conditions: [
    { key: "diabetes", label: "मधुमेह (Diabetes)" },
    { key: "high_bp", label: "उच्च रक्तचाप (High BP)" },
    { key: "heart_disease", label: "हृदय रोग" },
    { key: "asthma_lung", label: "दमा या फेफड़ों की बीमारी" },
    { key: "thyroid", label: "थायरॉइड" },
    { key: "kidney_disease", label: "गुर्दे की बीमारी" },
    { key: "liver_disease", label: "लीवर की बीमारी" },
    { key: "tb", label: "टीबी (TB)" },
    { key: "epilepsy", label: "मिर्गी / दौरे" },
    { key: "cancer", label: "कैंसर" },
    { key: "stroke", label: "स्ट्रोक / लकवा" },
    { key: "mental_health", label: "मानसिक स्वास्थ्य समस्या" },
  ],
  familyConditions: [
    { key: "diabetes", label: "मधुमेह" },
    { key: "heart_disease", label: "हृदय रोग" },
    { key: "high_bp", label: "उच्च रक्तचाप" },
    { key: "cancer", label: "कैंसर" },
  ],
  fileKinds: [
    { key: "blood_test", label: "खून की जाँच" },
    { key: "xray_scan", label: "एक्स-रे / स्कैन" },
    { key: "old_prescription", label: "पुराना पर्चा" },
    { key: "discharge_summary", label: "डिस्चार्ज समरी" },
    { key: "medicine_photo", label: "दवाई की फ़ोटो" },
    { key: "skin_body_photo", label: "त्वचा / शरीर की फ़ोटो" },
    { key: "other", label: "अन्य" },
  ],
  adviceLabels: {
    come_now: "डॉक्टर की सलाह: आज ही मिलें",
    visit_within_2_3_days: "डॉक्टर की सलाह: 2–3 दिनों में मिलें",
    routine: "डॉक्टर की सलाह: सामान्य फॉलो-अप",
    emergency_go_now: "डॉक्टर की सलाह: तुरंत अस्पताल / इमरजेंसी जाएँ",
    not_selected: "डॉक्टर का नोट संलग्न है",
  },
};
