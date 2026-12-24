import { type ReactNode, useEffect, useState } from "react";
import clsx from "clsx";
import { Card, CardBody } from "./Card";

export interface StatCardProps {
  label: string;
  value: string | number;
  trend?: string;
  trendTone?: "positive" | "negative" | "neutral";
  icon?: ReactNode;
  className?: string;
}

const trendClasses: Record<NonNullable<StatCardProps["trendTone"]>, string> = {
  positive: "text-success-700",
  negative: "text-danger-700",
  neutral: "text-ink-600",
};

export function StatCard({
  label,
  value,
  trend,
  trendTone = "neutral",
  icon,
  className,
}: StatCardProps) {
  const [displayValue, setDisplayValue] = useState<string | number>(value);

  useEffect(() => {
    if (typeof value !== "number" || value <= 0) {
      setDisplayValue(value);
      return;
    }
    if (
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setDisplayValue(value);
      return;
    }

    let frame = 0;
    const totalFrames = 14;
    const timer = setInterval(() => {
      frame += 1;
      const progress = frame / totalFrames;
      setDisplayValue(Math.round(value * progress));
      if (frame >= totalFrames) {
        clearInterval(timer);
        setDisplayValue(value);
      }
    }, 18);

    return () => clearInterval(timer);
  }, [value]);

  return (
    <Card className={clsx("transition-shadow duration-200 hover:shadow-md", className)}>
      <CardBody className="flex items-start justify-between gap-4">
        <div>
          <p className="text-small font-medium text-ink-600">{label}</p>
          <p className="mt-1.5 font-display text-h1 font-extrabold tracking-tight text-ink-900">
            {displayValue}
          </p>
          {trend && (
            <p className={clsx("mt-1 text-caption font-medium", trendClasses[trendTone])}>
              {trend}
            </p>
          )}
        </div>
        {icon && (
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-brand-50 to-accent-50 text-brand-600 border border-brand-100">
            {icon}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
