import { forwardRef, type InputHTMLAttributes, useId } from "react";
import clsx from "clsx";

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label: string;
  hint?: string;
  error?: string;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, hint, error, id, className, disabled, ...rest },
  ref
) {
  const generatedId = useId();
  const inputId = id ?? generatedId;
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;

  const describedBy = [hint ? hintId : null, error ? errorId : null]
    .filter(Boolean)
    .join(" ");

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={inputId} className="text-small font-medium text-ink-800">
        {label}
      </label>
      <input
        ref={ref}
        id={inputId}
        disabled={disabled}
        aria-invalid={Boolean(error) || undefined}
        aria-describedby={describedBy || undefined}
        className={clsx(
          "min-h-[44px] w-full rounded-lg border bg-white px-3.5 py-2 text-body text-ink-900 placeholder:text-ink-400",
          "transition-colors duration-150 ease-out",
          "disabled:cursor-not-allowed disabled:bg-ink-100 disabled:text-ink-500",
          error
            ? "border-danger-600 focus-visible:outline-danger-600"
            : "border-ink-300 hover:border-ink-400",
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
});
