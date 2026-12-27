import { API_BASE_URL } from "./api";
import { isPatientTtsSupported, normalizePatientLanguage } from "../content/patientLanguage";

export type ReadAloudSource = "provider" | "device" | "text_only";

export interface ReadAloudResult {
  source: ReadAloudSource;
  language: string;
  text: string;
}

function findVerifiedDeviceVoice(languageCode: string): SpeechSynthesisVoice | null {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  const normalized = languageCode.toLowerCase();
  const baseLang = normalized.split("-")[0];
  return (
    voices.find((v) => v.lang.toLowerCase() === normalized) ??
    voices.find((v) => v.lang.toLowerCase().startsWith(`${baseLang}-`) || v.lang.toLowerCase() === baseLang) ??
    null
  );
}

/**
 * 3-tier read-aloud:
 * 1. Provider voice (POST /api/tts)
 * 2. Verified device voice matching the exact language (never silently switches language)
 * 3. Clear text fallback
 */
export async function readAloudWithFallback(
  text: string,
  language: string,
  pace = 1.0
): Promise<ReadAloudResult> {
  const targetLang = normalizePatientLanguage(language);

  if (isPatientTtsSupported(targetLang)) {
    try {
      const response = await fetch(`${API_BASE_URL}/api/tts`, {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, language: targetLang, pace }),
      });
      if (response.ok) {
        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const audio = new Audio(url);
        audio.onended = () => URL.revokeObjectURL(url);
        await audio.play();
        return { source: "provider", language: targetLang, text };
      }
    } catch {
      // Fall through to verified device voice
    }
  }

  const deviceVoice = findVerifiedDeviceVoice(targetLang);
  if (deviceVoice && typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.voice = deviceVoice;
    utterance.lang = targetLang;
    utterance.rate = pace;
    window.speechSynthesis.speak(utterance);
    return { source: "device", language: targetLang, text };
  }

  return { source: "text_only", language: targetLang, text };
}
