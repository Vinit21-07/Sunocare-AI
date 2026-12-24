import { useState } from "react";
import clsx from "clsx";
import { Image as ImageIcon } from "lucide-react";
import { type ImageSlotConfig } from "../../content/site";

export interface ResponsiveImageSlotProps {
  slot: ImageSlotConfig;
  priority?: boolean;
  className?: string;
}

export function ResponsiveImageSlot({
  slot,
  priority = false,
  className,
}: ResponsiveImageSlotProps) {
  const [hasError, setHasError] = useState(false);

  if (hasError) {
    return (
      <div
        role="img"
        aria-label={slot.alt}
        style={{ aspectRatio: `${slot.width} / ${slot.height}` }}
        className={clsx(
          "flex w-full flex-col items-center justify-center gap-2 rounded-2xl border border-brand-200/80 bg-gradient-to-br from-brand-50 via-white to-accent-50 p-6 text-center shadow-sm",
          className
        )}
      >
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
          <ImageIcon className="h-5 w-5" aria-hidden="true" />
        </span>
        <p className="text-small font-semibold text-ink-800">{slot.placeholderLabel}</p>
        <p className="text-caption text-ink-500">
          Drop <code className="font-mono">/images/{slot.filename}</code> to display licensed photo
        </p>
      </div>
    );
  }

  return (
    <img
      src={`/images/${slot.filename}`}
      alt={slot.alt}
      width={slot.width}
      height={slot.height}
      loading={priority ? "eager" : "lazy"}
      onError={() => setHasError(true)}
      className={clsx("w-full h-auto rounded-2xl object-cover shadow-md", className)}
    />
  );
}
