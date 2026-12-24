import clsx from "clsx";

export interface SkeletonProps {
  className?: string;
  variant?: "text" | "rectangular" | "circular";
}

export function Skeleton({ className, variant = "text" }: SkeletonProps) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        "animate-shimmer bg-ink-200/80",
        variant === "text" && "h-4 w-full rounded-md",
        variant === "rectangular" && "h-24 w-full rounded-lg",
        variant === "circular" && "h-10 w-10 rounded-full",
        className
      )}
    />
  );
}
