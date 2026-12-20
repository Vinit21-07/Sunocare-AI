import { type ReactNode } from "react";
import clsx from "clsx";
import { AlertCircle, CheckCircle2, Info, TriangleAlert, X } from "lucide-react";

export type AlertVariant = "info" | "success" | "warning" | "danger";

export interface AlertProps {
  variant?: AlertVariant;
  title?: string;
  children: ReactNode;
  onDismiss?: () => void;
  className?: string;
}

const variantStyles: Record<AlertVariant, { container: string; icon: ReactNode }> = {
  info: {
    container: "bg-info-50 border-info-200 text-info-800",
    icon: <Info className="h-5 w-5 shrink-0 text-info-700" aria-hidden="true" />,
  },
  success: {
    container: "bg-success-50 border-success-200 text-success-800",
    icon: <CheckCircle2 className="h-5 w-5 shrink-0 text-success-700" aria-hidden="true" />,
  },
  warning: {
    container: "bg-warning-50 border-warning-200 text-warning-800",
    icon: <TriangleAlert className="h-5 w-5 shrink-0 text-warning-700" aria-hidden="true" />,
  },
  danger: {
    container: "bg-danger-50 border-danger-200 text-danger-800",
    icon: <AlertCircle className="h-5 w-5 shrink-0 text-danger-700" aria-hidden="true" />,
  },
};

export function Alert({
  variant = "info",
  title,
  children,
  onDismiss,
  className,
}: AlertProps) {
  const styles = variantStyles[variant];

  return (
    <div
      role={variant === "danger" || variant === "warning" ? "alert" : "status"}
      className={clsx(
        "flex items-start gap-3 rounded-xl border p-4 text-small",
        styles.container,
        className
      )}
    >
      {styles.icon}
      <div className="flex-1 min-w-0">
        {title && <p className="font-semibold mb-0.5">{title}</p>}
        <div>{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss alert"
          className="rounded-md p-1 opacity-75 hover:opacity-100 transition-opacity duration-150 cursor-pointer"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      )}
    </div>
  );
}
