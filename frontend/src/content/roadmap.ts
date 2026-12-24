export type RoadmapStatus = "In development" | "Planned" | "Research";

export interface RoadmapStage {
  stage: string;
  title: string;
  status: RoadmapStatus;
  summary: string;
  items: string[];
}

export const roadmapStages: RoadmapStage[] = [
  {
    stage: "Stage 1",
    title: "Functional MVP",
    status: "In development",
    summary:
      "Core multilingual intake and doctor review workflow for Marathi, Hindi, and English.",
    items: [
      "Role-based patient and doctor accounts with Argon2id + HttpOnly cookie sessions",
      "Patient profile and preferred language selection (Marathi, Hindi, English)",
      "Browser voice recording, audio validation, and 16 kHz mono WAV normalisation",
      "Speech-to-text, labelled AI translation, and structured symptom extraction",
      "Patient confirmation before sharing and doctor review/edit/reply workflow",
    ],
  },
  {
    stage: "Stage 2",
    title: "Advanced AI & Accessibility",
    status: "Planned",
    summary:
      "Expanding language coverage, assistive input modes, and production-grade infrastructure.",
    items: [
      "Phased evaluation and testing of the remaining 20 scheduled Indian languages",
      "Regional dialects and mixed-language (code-switched) speech handling",
      "Text and pictogram communication for non-verbal or low-literacy workflows",
      "Caregiver-assisted intake mode",
      "Redis-backed rate limiting, audit logging, and doctor identity verification",
    ],
  },
  {
    stage: "Stage 3",
    title: "Sign Language & Research",
    status: "Research",
    summary:
      "Long-term accessibility research for Deaf and hard-of-hearing patients.",
    items: [
      "Camera-based Indian Sign Language (ISL) recognition research",
      "Bidirectional visual/text clinical communication studies",
    ],
  },
];
