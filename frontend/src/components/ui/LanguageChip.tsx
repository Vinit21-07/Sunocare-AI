import clsx from "clsx";
import { Languages } from "lucide-react";

export interface LanguageChipProps {
  nativeName: string;
  englishName: string;
  className?: string;
}

export function LanguageChip({ nativeName, englishName, className }: LanguageChipProps) {
  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1.5 rounded-full border border-brand-200 bg-brand-50 px-3 py-1 text-small font-medium text-brand-800",
        className
      )}
    >
      <Languages className="h-3.5 w-3.5 text-brand-600 shrink-0" aria-hidden="true" />
      <span>
        {nativeName} · {englishName}
      </span>
    </span>
  );
}
