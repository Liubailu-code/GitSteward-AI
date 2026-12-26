import { cn } from "@/lib/utils";

export function ProgressBar({
  value,
  tone = "primary",
  className
}: {
  value: number;
  tone?: "primary" | "success" | "warning" | "danger";
  className?: string;
}) {
  const clamped = Number.isFinite(value) ? Math.max(0, Math.min(100, value)) : 0;
  const fillClass = { primary: "bg-primary", success: "bg-success", warning: "bg-warning", danger: "bg-danger" }[tone];
  return (
    <div role="progressbar" aria-label="进度" aria-valuenow={clamped} className={cn("h-1.5 w-full overflow-hidden rounded-full bg-muted", className)}>
      <div
        className={cn("h-full rounded-full transition-transform duration-200 origin-left ease-out", fillClass)}
        style={{ transform: `scaleX(${clamped / 100})` }}
      />
    </div>
  );
}
