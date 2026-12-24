import { lazy, Suspense, useEffect, useState } from "react";
import clsx from "clsx";

const LazyOrbScene = lazy(() => import("./OrbScene"));

function hasWebGLSupport(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      window.WebGLRenderingContext &&
        (canvas.getContext("webgl") || canvas.getContext("experimental-webgl"))
    );
  } catch {
    return false;
  }
}

function StaticOrbFallback({ size = "md" }: { size?: "sm" | "md" }) {
  return (
    <div
      aria-hidden="true"
      className={clsx(
        "relative flex items-center justify-center",
        size === "sm" ? "h-28 w-28" : "h-64 w-64 sm:h-72 sm:w-72"
      )}
    >
      <div className="absolute inset-2 rounded-full border border-brand-200/70" />
      <div className="absolute inset-6 rounded-full border border-accent-100/80" />
      <div
        className={clsx(
          "rounded-full bg-gradient-to-br from-brand-500 via-brand-600 to-accent-600 shadow-lg",
          size === "sm" ? "h-16 w-16" : "h-36 w-36 sm:h-44 sm:w-44"
        )}
      />
    </div>
  );
}

export interface OrbVisualProps {
  audioLevel?: number;
  size?: "sm" | "md";
  className?: string;
}

export function OrbVisual({ audioLevel = 0, size = "md", className }: OrbVisualProps) {
  const [canRender3D, setCanRender3D] = useState(false);

  useEffect(() => {
    const reducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!reducedMotion && hasWebGLSupport()) {
      setCanRender3D(true);
    }
  }, []);

  if (!canRender3D) {
    return (
      <div className={clsx("flex items-center justify-center", className)}>
        <StaticOrbFallback size={size} />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className={clsx(
        "relative flex items-center justify-center",
        size === "sm" ? "h-32 w-32" : "h-72 w-full sm:h-80",
        className
      )}
    >
      <Suspense fallback={<StaticOrbFallback size={size} />}>
        <LazyOrbScene audioLevel={audioLevel} className="h-full w-full" />
      </Suspense>
    </div>
  );
}
