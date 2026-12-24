export interface FaqItem {
  id: string;
  question: string;
  answer: string;
}

export const faqItems: FaqItem[] = [
  {
    id: "is-this-a-doctor",
    question: "Is SunoCare AI a doctor or a diagnostic tool?",
    answer:
      "No. SunoCare AI is strictly a communication and documentation assistant. It never diagnoses medical conditions and never recommends or prescribes medication.",
  },
  {
    id: "which-languages-work",
    question: "Which languages work today?",
    answer:
      "Marathi, Hindi, and English are currently in development as our first MVP languages. All other 20 scheduled Indian languages, regional dialects, and Indian Sign Language are listed honestly as Planned or Research and are not yet available.",
  },
  {
    id: "is-data-stored",
    question: "Is my voice recording or personal data stored?",
    answer:
      "In the current build, microphone check recordings are processed in temporary files and immediately deleted—they are never stored. Account details (name, email, hashed password, and optional date of birth) are stored in PostgreSQL behind authenticated sessions.",
  },
  {
    id: "is-it-free",
    question: "Is SunoCare AI free to use?",
    answer:
      "SunoCare AI is an open hackathon prototype. There is no commercial billing or paid plan.",
  },
  {
    id: "ready-for-clinical-use",
    question: "Is this ready for real clinical use?",
    answer:
      "No. SunoCare AI is a hackathon prototype in active development. It must not be used for real medical emergencies or clinical care. In an emergency in India, call 112 or visit the nearest hospital.",
  },
  {
    id: "how-ai-is-labelled",
    question: "How do I know what was written by AI versus the patient?",
    answer:
      "The patient's original statement is always preserved verbatim. Every AI-generated translation and extracted fact carries a visible 'AI-generated' badge, unmentioned fields are marked 'not stated', and both the patient and doctor review the summary.",
  },
];
