import { type ReactNode } from "react";
import clsx from "clsx";

export interface CardProps {
  children: ReactNode;
  className?: string;
  interactive?: boolean;
}

export interface CardSectionProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className, interactive = false }: CardProps) {
  return (
    <div
      className={clsx(
        "rounded-2xl border border-ink-200/80 bg-surface-card shadow-sm",
        interactive && "transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-md",
        className
      )}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className }: CardSectionProps) {
  return (
    <div className={clsx("border-b border-ink-100 px-6 py-4", className)}>
      {children}
    </div>
  );
}

export function CardBody({ children, className }: CardSectionProps) {
  return <div className={clsx("p-6", className)}>{children}</div>;
}

export function CardFooter({ children, className }: CardSectionProps) {
  return (
    <div
      className={clsx(
        "border-t border-ink-100 bg-ink-50/50 px-6 py-4 rounded-b-2xl",
        className
      )}
    >
      {children}
    </div>
  );
}
