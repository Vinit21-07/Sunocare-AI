// Machine-assisted wording. Needs review by a native speaker and a clinician before real use.
import type { IntakeLabelSet } from "./intake.en";

export const intakeMr: IntakeLabelSet = {
  sections: [
    "१. त्रास / लक्षणे",
    "२. तुमच्याबद्दल",
    "३. या त्रासाबद्दल",
    "४. आरोग्य इतिहास",
    "५. औषधे व अॅलर्जी",
    "६. रिपोर्ट व मोजमाप",
  ],
  skip: "पुढे जा (Skip)",
  notSure: "खात्री नाही",
  preferNotToSay: "सांगायचे नाही",
  saveAndSendNow: "जतन करा आणि आता पाठवा",
  emergencyBanner:
    "यासाठी तातडीची मदत लागू शकते. कृपया आता ११२ वर कॉल करा किंवा जवळच्या रुग्णालयात जा. तुम्ही हा फॉर्म पाठवू शकता.",
  conditions: [
    { key: "diabetes", label: "मधुमेह (Diabetes)" },
    { key: "high_bp", label: "उच्च रक्तदाब (High BP)" },
    { key: "heart_disease", label: "हृदयविकार" },
    { key: "asthma_lung", label: "दमा किंवा फुफ्फुसाचा आजार" },
    { key: "thyroid", label: "थायरॉईड" },
    { key: "kidney_disease", label: "मूत्रपिंडाचा आजार" },
    { key: "liver_disease", label: "यकृताचा आजार" },
    { key: "tb", label: "क्षयरोग (TB)" },
    { key: "epilepsy", label: "मिरगी / झटके" },
    { key: "cancer", label: "कर्करोग (Cancer)" },
    { key: "stroke", label: "पक्षाघात (Stroke)" },
    { key: "mental_health", label: "मानसिक आरोग्य समस्या" },
  ],
  familyConditions: [
    { key: "diabetes", label: "मधुमेह" },
    { key: "heart_disease", label: "हृदयविकार" },
    { key: "high_bp", label: "उच्च रक्तदाब" },
    { key: "cancer", label: "कर्करोग" },
  ],
  fileKinds: [
    { key: "blood_test", label: "रक्त तपासणी" },
    { key: "xray_scan", label: "एक्स-रे / स्कॅन" },
    { key: "old_prescription", label: "जुनी चिठ्ठी" },
    { key: "discharge_summary", label: "डिस्चार्ज समरी" },
    { key: "medicine_photo", label: "औषधाचा फोटो" },
    { key: "skin_body_photo", label: "त्वचा / शरीराचा फोटो" },
    { key: "other", label: "इतर" },
  ],
  adviceLabels: {
    come_now: "डॉक्टरांचा सल्ला: आजच भेटा",
    visit_within_2_3_days: "डॉक्टरांचा सल्ला: २–३ दिवसांत भेटा",
    routine: "डॉक्टरांचा सल्ला: नियमित तपासणीसाठी या",
    emergency_go_now: "डॉक्टरांचा सल्ला: ताबडतोब रुग्णालयात जा",
    not_selected: "डॉक्टरांची नोंद जोडली आहे",
  },
};
