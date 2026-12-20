import { type TextareaHTMLAttributes, useId } from "react";
import clsx from "clsx";

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string;
  hint?: string;
  error?: string;
}

export function Textarea({
  label,
  hint,
  error,
  id,
  className,
  disabled,
  rows = 4,
  ...rest
}: TextareaProps) {
  const generatedId = useId();
  const textareaId = id ?? generatedId;
  const hintId = `${textareaId}-hint`;
  const errorId = `${textareaId}-error`;

  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={textareaId} className="text-small font-medium text-ink-800">
        {label}
      </label>
      <textarea
        id={textareaId}
        rows={rows}
        disabled={disabled}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy || undefined}
        className={clsx(
          "w-full rounded-lg border bg-white px-3.5 py-2.5 text-body text-ink-900 placeholder:text-ink-400",
          "transition-colors duration-150 ease-out",
          "disabled:cursor-not-allowed disabled:bg-ink-100 disabled:text-ink-500",
          error ? "border-danger-600" : "border-ink-300 hover:border-ink-400",
          className
        )}
        {...rest}
      />
      {hint && !error && (
        <p id={hintId} className="text-caption text-ink-500">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} role="alert" className="text-caption font-medium text-danger-700">
          {error}
        </p>
      )}
    </div>
  );
}
