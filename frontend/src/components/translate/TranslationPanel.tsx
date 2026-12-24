import { type FormEvent, useEffect, useState } from "react";
import { ArrowLeftRight, Languages } from "lucide-react";
import {
  AIGeneratedBadge,
  Alert,
  Button,
  Card,
  CardBody,
  CardHeader,
  Select,
  Textarea,
} from "../ui";
import { ApiError, type TranslateResponse, translateText } from "../../lib/api";

export type TranslationDirection =
  | "mr-IN->en-IN"
  | "hi-IN->en-IN"
  | "en-IN->mr-IN"
  | "en-IN->hi-IN";

const directionOptions: Array<{
  value: TranslationDirection;
  label: string;
  source: string;
  target: string;
}> = [
  { value: "mr-IN->en-IN", label: "Marathi → English", source: "mr-IN", target: "en-IN" },
  { value: "hi-IN->en-IN", label: "Hindi → English", source: "hi-IN", target: "en-IN" },
  { value: "en-IN->mr-IN", label: "English → Marathi", source: "en-IN", target: "mr-IN" },
  { value: "en-IN->hi-IN", label: "English → Hindi", source: "en-IN", target: "hi-IN" },
];

const warningMessages: Record<string, string> = {
  numbers_may_have_changed:
    "Some numbers or dosages in the source text may not match the translation. Double-check all numbers.",
  long_text_split:
    "Long text was split into smaller sentence groups for translation. Check flow across sentences.",
};

export interface TranslationPanelProps {
  translationConfigured: boolean;
  initialText?: string;
  initialDirection?: TranslationDirection;
}

export function TranslationPanel({
  translationConfigured,
  initialText = "",
  initialDirection = "mr-IN->en-IN",
}: TranslationPanelProps) {
  const [direction, setDirection] = useState<TranslationDirection>(initialDirection);
  const [inputText, setInputText] = useState(initialText);
  const [result, setResult] = useState<TranslateResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isTranslating, setIsTranslating] = useState(false);

  useEffect(() => {
    if (initialText) {
      setInputText(initialText);
    }
  }, [initialText]);

  useEffect(() => {
    setDirection(initialDirection);
  }, [initialDirection]);

  const activeDir =
    directionOptions.find((d) => d.value === direction) ?? directionOptions[0];

  const handleSubmit = async (e?: FormEvent<HTMLFormElement>) => {
    e?.preventDefault();
    if (isTranslating || !translationConfigured) return;

    const trimmed = inputText.trim();
    if (!trimmed) {
      setErrorMsg("Enter text to translate.");
      return;
    }

    setErrorMsg(null);
    setIsTranslating(true);
    try {
      const data = await translateText({
        text: trimmed,
        source_language: activeDir.source,
        target_language: activeDir.target,
      });
      setResult(data);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.code === "ai_not_configured") {
          setErrorMsg("Translation is not configured on this server.");
        } else {
          setErrorMsg(err.message);
        }
      } else {
        setErrorMsg("Could not translate right now. Please try again.");
      }
    } finally {
      setIsTranslating(false);
    }
  };

  return (
    <div className="space-y-6">
      {!translationConfigured && (
        <Alert variant="warning" title="AI not configured">
          Translation is not configured on this server. Set AI_PROVIDER=sarvam and SARVAM_API_KEY
          in the backend environment to enable translation.
        </Alert>
      )}

      <Card>
        <CardHeader className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ArrowLeftRight className="h-5 w-5 text-brand-600" aria-hidden="true" />
            <h2 className="text-h4 font-semibold text-ink-900">Translate text</h2>
          </div>
          <AIGeneratedBadge />
        </CardHeader>
        <CardBody>
          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            <div className="max-w-xs">
              <Select
                label="Translation direction"
                value={direction}
                onChange={(e) => setDirection(e.target.value as TranslationDirection)}
                options={directionOptions.map((d) => ({ value: d.value, label: d.label }))}
              />
            </div>

            <Textarea
              label="Original text"
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Enter text in Marathi, Hindi, or English..."
              rows={4}
              hint="Your original text is always preserved unchanged alongside the translation."
            />

            <div className="flex flex-wrap items-center gap-3">
              <Button
                type="submit"
                variant="primary"
                size="lg"
                loading={isTranslating}
                disabled={!translationConfigured || isTranslating || !inputText.trim()}
                leftIcon={<Languages className="h-4 w-4" aria-hidden="true" />}
              >
                Translate
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>

      {errorMsg && (
        <Alert variant="danger" title="Translation failed">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{errorMsg}</span>
            {translationConfigured && (
              <Button variant="secondary" size="sm" onClick={() => void handleSubmit()}>
                Retry
              </Button>
            )}
          </div>
        </Alert>
      )}

      {result && (
        <Card>
          <CardHeader className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-h4 font-semibold text-ink-900">Translation result</h3>
              <AIGeneratedBadge />
            </div>
            <p className="text-small font-medium text-info-800 bg-info-50 border border-info-200 rounded-xl px-3.5 py-2">
              AI-generated translation. May contain errors. Check important details such as
              medicines, doses, allergies and numbers.
            </p>
          </CardHeader>
          <CardBody className="space-y-4">
            {result.warnings.length > 0 && (
              <Alert variant="warning" title="Please review carefully">
                <ul className="list-disc pl-5 space-y-1">
                  {result.warnings.map((w) => (
                    <li key={w}>{warningMessages[w] ?? w}</li>
                  ))}
                </ul>
              </Alert>
            )}

            <div className="grid gap-4 md:grid-cols-2">
              <div className="rounded-xl border border-ink-200 bg-ink-50/50 p-4 space-y-1.5">
                <p className="text-caption font-semibold uppercase tracking-wider text-ink-500">
                  Original ({activeDir.source})
                </p>
                <p className="text-body leading-relaxed text-ink-900 whitespace-pre-wrap">
                  {result.original_text}
                </p>
              </div>
              <div className="rounded-xl border border-info-200 bg-info-50/40 p-4 space-y-1.5">
                <p className="text-caption font-semibold uppercase tracking-wider text-info-800">
                  AI Translation ({activeDir.target})
                </p>
                <p className="text-body leading-relaxed text-ink-900 whitespace-pre-wrap">
                  {result.translated_text}
                </p>
              </div>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  );
}
