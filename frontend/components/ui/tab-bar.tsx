"use client";

import * as RadixTabs from "@radix-ui/react-tabs";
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
  className
}: {
  value: T;
  onValueChange: (next: T) => void;
  items: readonly TabItem<T>[];
  variant?: "segmented" | "pills";
  className?: string;
}) {
  const isPills = variant === "pills";

  return (
    <RadixTabs.Root value={value} onValueChange={(next) => onValueChange(next as T)}>
      <RadixTabs.List
        className={cn(
          isPills
            ? "flex w-full flex-wrap items-center gap-1.5"
            : "inline-flex w-full items-center gap-1 overflow-x-auto rounded-xl border border-border/80 bg-muted/65 p-1",
          className
        )}
      >
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <RadixTabs.Trigger
              key={item.value}
              value={item.value}
              className={cn(
                "group relative inline-flex shrink-0 items-center gap-1.5 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                isPills
                  ? "rounded-full border border-border/80 bg-background/85 px-2.5 py-1.5 text-muted-foreground hover:border-primary/35 hover:bg-accent/70 hover:text-accent-foreground focus-visible:ring-offset-1 focus-visible:ring-offset-background data-[state=active]:border-primary data-[state=active]:bg-primary data-[state=active]:font-semibold data-[state=active]:text-primary-foreground data-[state=active]:shadow-glow data-[state=active]:ring-1 data-[state=active]:ring-inset data-[state=active]:ring-white/20"
                  : "rounded-lg px-3 py-1.5 text-muted-foreground hover:bg-background/60 hover:text-foreground data-[state=active]:bg-primary data-[state=active]:font-semibold data-[state=active]:text-primary-foreground data-[state=active]:shadow-sm"
              )}
            >
              {Icon && (
                <Icon className="h-3.5 w-3.5 shrink-0 opacity-75 transition-opacity group-hover:opacity-100 group-data-[state=active]:opacity-100" />
              )}
              <span>{item.label}</span>
              {typeof item.count === "number" && (
                <span
                  className={cn(
                    "rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none tabular-nums transition-colors",
                    isPills
                      ? "bg-muted text-muted-foreground group-hover:bg-background/80 group-data-[state=active]:bg-primary-foreground/20 group-data-[state=active]:text-primary-foreground"
                      : "bg-background/80 text-muted-foreground group-data-[state=active]:bg-primary-foreground/20 group-data-[state=active]:text-primary-foreground"
                  )}
                >
                  {item.count}
                </span>
              )}
            </RadixTabs.Trigger>
          );
        })}
      </RadixTabs.List>
    </RadixTabs.Root>
  );
}
