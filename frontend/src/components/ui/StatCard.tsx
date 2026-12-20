import { type ReactNode } from "react";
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
  return (
    <Card className={className}>
      <CardBody className="flex items-start justify-between gap-4">
        <div>
          <p className="text-small font-medium text-ink-600">{label}</p>
          <p className="mt-1 text-h2 font-bold text-ink-900">{value}</p>
          {trend && (
            <p className={clsx("mt-1 text-caption font-medium", trendClasses[trendTone])}>
              {trend}
            </p>
          )}
        </div>
        {icon && (
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
            {icon}
          </div>
        )}
      </CardBody>
    </Card>
  );
}
