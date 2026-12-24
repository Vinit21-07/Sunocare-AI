export interface TeamMember {
  name: string;
  role: string;
  bio: string;
}

export interface ImageSlotConfig {
  id: string;
  filename: string;
  width: number;
  height: number;
  alt: string;
  searchQuery: string;
  placeholderLabel: string;
}

export const siteConfig = {
  name: "SunoCare AI",
  tagline: "Inclusive Multilingual Healthcare Communication for India",
  safetyDisclaimer:
    "SunoCare AI is a communication and documentation assistant and does not diagnose or prescribe.",
  prototypeNote:
    "Hackathon prototype — features marked Planned or In development are not ready for clinical use.",
  // Leave team empty until real contributors are added; AboutPage hides the team section when empty.
  team: [] as TeamMember[],
};

export const imageSlots: Record<string, ImageSlotConfig> = {
  "hero-doctor-patient-consult": {
    id: "hero-doctor-patient-consult",
    filename: "hero-doctor-patient-consult.webp",
    width: 1600,
    height: 1100,
    alt: "Illustration placeholder: doctor and patient in a bright Indian clinic consultation",
    searchQuery: "indian doctor talking with patient clinic warm bright",
    placeholderLabel: "Doctor & patient consultation (1600×1100)",
  },
  "patient-voice-phone": {
    id: "patient-voice-phone",
    filename: "patient-voice-phone.webp",
    width: 1200,
    height: 800,
    alt: "Illustration placeholder: patient speaking into a smartphone",
    searchQuery: "indian person speaking into smartphone",
    placeholderLabel: "Patient speaking into smartphone (1200×800)",
  },
  "doctor-reviewing-tablet": {
    id: "doctor-reviewing-tablet",
    filename: "doctor-reviewing-tablet.webp",
    width: 1200,
    height: 800,
    alt: "Illustration placeholder: doctor reviewing structured notes on a tablet",
    searchQuery: "indian doctor reviewing tablet screen",
    placeholderLabel: "Doctor reviewing structured summary (1200×800)",
  },
  "family-caregiver": {
    id: "family-caregiver",
    filename: "family-caregiver.webp",
    width: 1200,
    height: 800,
    alt: "Illustration placeholder: family caregiver assisting an older adult",
    searchQuery: "indian family caregiver helping elderly parent",
    placeholderLabel: "Family caregiver assisting patient (1200×800)",
  },
  "clinic-reception-india": {
    id: "clinic-reception-india",
    filename: "clinic-reception-india.webp",
    width: 1200,
    height: 800,
    alt: "Illustration placeholder: bright clinic reception area in India",
    searchQuery: "bright modern clinic reception india",
    placeholderLabel: "Bright clinic reception (1200×800)",
  },
};
