const EMERGENCY_SYMPTOM_KEYS = new Set([
  "chest_pain",
  "breathless",
  "fainting",
  "seizure",
  "heavy_bleeding",
]);

const EN_EMERGENCY_PHRASES = [
  "chest pain",
  "pain in chest",
  "difficulty breathing",
  "trouble breathing",
  "shortness of breath",
  "can't breathe",
  "cannot breathe",
  "unable to breathe",
  "breathless",
  "fainting",
  "fainted",
  "passed out",
  "unconscious",
  "seizure",
  "convulsion",
  "heavy bleeding",
  "severe bleeding",
];

const INDIC_EMERGENCY_PHRASES = [
  "छातीत दुखत",
  "छाती दुखत",
  "श्वास घेण्यास त्रास",
  "श्वास लागणे",
  "बेशुद्ध",
  "झटके",
  "जास्त रक्तस्त्राव",
  "सीने में दर्द",
  "छाती में दर्द",
  "सांस लेने में तकलीफ",
  "सांस फूलना",
  "बेहोश",
  "दौरे",
  "तेज खून",
  "ज्यादा खून",
];

const EN_NEGATIONS = new Set([
  "no",
  "not",
  "never",
  "without",
  "denies",
  "denied",
  "neither",
  "nor",
  "don't",
  "doesn't",
  "didn't",
]);

const INDIC_NEGATIONS = ["नाही", "नाहीत", "नको", "नहीं", "न", "बिना", "मत"];

function clauseHasUnnegatedEnglishEmergency(clause: string): boolean {
  const lowered = clause.toLowerCase();
  for (const phrase of EN_EMERGENCY_PHRASES) {
    let idx = lowered.indexOf(phrase);
    while (idx !== -1) {
      const prefixWords = (lowered.slice(0, idx).match(/[a-z']+/g) ?? []).slice(-3);
      if (!prefixWords.some((w) => EN_NEGATIONS.has(w))) {
        return true;
      }
      idx = lowered.indexOf(phrase, idx + phrase.length);
    }
  }
  return false;
}

function clauseHasUnnegatedIndicEmergency(clause: string): boolean {
  for (const phrase of INDIC_EMERGENCY_PHRASES) {
    if (clause.includes(phrase)) {
      if (!INDIC_NEGATIONS.some((neg) => clause.includes(neg))) {
        return true;
      }
    }
  }
  return false;
}

export function evaluateEmergencyWarning(params: {
  symptoms?: string[];
  severity?: number | null;
  text?: string | null;
}): boolean {
  const { symptoms = [], severity = null, text = "" } = params;
  if (symptoms.some((s) => EMERGENCY_SYMPTOM_KEYS.has(s))) return true;
  if (severity !== null && severity !== undefined && severity >= 8) return true;
  if (!text || !text.trim()) return false;

  const clauses = text.split(/[.,;!?\n।॥]+/);
  for (const rawClause of clauses) {
    const clause = rawClause.trim();
    if (!clause) continue;
    if (clauseHasUnnegatedEnglishEmergency(clause)) return true;
    if (clauseHasUnnegatedIndicEmergency(clause)) return true;
  }
  return false;
}
