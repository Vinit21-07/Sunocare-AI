import clsx from "clsx";

export interface AvatarProps {
  name: string;
  src?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const sizeClasses: Record<NonNullable<AvatarProps["size"]>, string> = {
  sm: "h-8 w-8 text-caption",
  md: "h-10 w-10 text-small",
  lg: "h-12 w-12 text-body",
};

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function Avatar({ name, src, size = "md", className }: AvatarProps) {
  if (src) {
    return (
      <img
        src={src}
        alt={name}
        className={clsx(
          "inline-block rounded-full object-cover border border-ink-200 bg-ink-100",
          sizeClasses[size],
          className
        )}
      />
    );
  }

  return (
    <span
      role="img"
      aria-label={name}
      className={clsx(
        "inline-flex items-center justify-center rounded-full bg-brand-100 text-brand-800 font-semibold border border-brand-200",
        sizeClasses[size],
        className
      )}
    >
      {getInitials(name)}
    </span>
  );
}
