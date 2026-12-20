import { type ReactNode } from "react";
import clsx from "clsx";

export interface PageContainerProps {
  children: ReactNode;
  maxWidth?: "md" | "lg" | "xl" | "2xl";
  className?: string;
}

const maxWidthClasses: Record<NonNullable<PageContainerProps["maxWidth"]>, string> = {
  md: "max-w-3xl",
  lg: "max-w-5xl",
  xl: "max-w-6xl",
  "2xl": "max-w-7xl",
};

export function PageContainer({
  children,
  maxWidth = "xl",
  className,
}: PageContainerProps) {
  return (
    <div
      className={clsx(
        "mx-auto w-full px-4 py-6 sm:px-6 sm:py-8 lg:px-8",
        maxWidthClasses[maxWidth],
        className
      )}
    >
      {children}
    </div>
  );
}
