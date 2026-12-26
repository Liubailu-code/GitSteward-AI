"use client";


import { cn } from "@/lib/utils";

export type TabItem<T extends string = string> = {
  value: T;
  label: string;
  count?: number;
  icon?: React.ComponentType<{ className?: string }>;
};

export function TabBar<T extends string>({
  value,
  onValueChange,
  items,
  variant = "segmented",
  ariaLabel = "切换视图",
  className
}: {
  value: T;
  onValueChange: (next: T) => void;
  items: readonly TabItem<T>[];
  variant?: "segmented" | "pills";
  className?: string;
  ariaLabel?: string;
}) {
  const isPills = variant === "pills";

  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={cn(
        "flex w-full min-w-0 items-center gap-1",
        isPills ? "flex-wrap" : "overflow-x-auto rounded-lg bg-muted p-1",
        className
      )}
    >
      {items.map(({ value: id, icon: Icon, label, count }, index) => (
        <button
          key={id}
          type="button"
          aria-pressed={id === value}
          onClick={() => onValueChange(id)}
          onKeyDown={(event) => {
            const last = items.length - 1;
            const next = { ArrowLeft: index ? index - 1 : last, ArrowRight: index === last ? 0 : index + 1,
              Home: 0, End: last }[event.key];
            if (next === undefined) return;
            event.preventDefault();
            const buttons = event.currentTarget.parentElement?.querySelectorAll("button");
            buttons?.[next]?.focus();
            onValueChange(items[next].value);
          }}
          className={cn(
            "inline-flex min-h-8 shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-offset-[-2px]",
            value === id
              ? isPills ? "bg-primary text-primary-foreground" : "bg-card font-semibold text-foreground shadow-sm"
              : "text-muted-foreground hover:bg-accent hover:text-foreground"
          )}
        >
          {Icon && <Icon className="h-3.5 w-3.5" />}
          {label}
          {typeof count === "number" && <span className="tabular-nums">{count}</span>}
        </button>
      ))}
    </div>
  );
}
