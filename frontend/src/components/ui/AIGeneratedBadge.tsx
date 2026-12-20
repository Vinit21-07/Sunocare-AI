import { useId, useState } from "react";
import clsx from "clsx";
import { Info, Sparkles } from "lucide-react";

export interface AIGeneratedBadgeProps {
  className?: string;
  tooltipText?: string;
}

export function AIGeneratedBadge({
  className,
  tooltipText = "Review before relying on this",
}: AIGeneratedBadgeProps) {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();

  return (
    <span
      className={clsx("relative inline-flex items-center", className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-describedby={open ? tooltipId : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex items-center gap-1 rounded-full border border-info-200 bg-info-50 px-2.5 py-0.5 text-caption font-semibold text-info-800 hover:bg-info-100 transition-colors duration-150 cursor-pointer"
      >
        <Sparkles className="h-3 w-3 text-info-700" aria-hidden="true" />
        <span>AI-generated</span>
        <Info className="h-3 w-3 text-info-700" aria-hidden="true" />
      </button>

      {open && (
        <span
          id={tooltipId}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-30 mb-1.5 w-max max-w-xs -translate-x-1/2 rounded-lg bg-ink-900 px-2.5 py-1.5 text-caption font-medium text-white shadow-md"
        >
          {tooltipText}
        </span>
      )}
    </span>
  );
}
