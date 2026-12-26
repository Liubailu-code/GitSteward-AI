"use client";

import { useEffect, useState } from "react";
import { TabBar } from "@/components/ui/tab-bar";
import { ToggleSwitch } from "@/components/ui/toggle-switch";

type Finish = "plain" | "mist" | "glass";

function updatePreference(name: "finish" | "motion", value: string) {
  document.documentElement.dataset[name] = value;
  try {
    localStorage.setItem("gitsteward-" + name, value);
  } catch {
    // Preferences still work for the current page if storage is disabled.
  }
}

export function AppearanceSettings() {
  const [finish, setFinish] = useState<Finish>("glass");
  const [reduced, setReduced] = useState(false);
  useEffect(() => {
    const { finish, motion } = document.documentElement.dataset;
    if (finish === "mist" || finish === "plain") setFinish(finish);
    setReduced(motion === "reduce");
  }, []);
  return (
    <section className="mt-5 space-y-4 border-t pt-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">界面材质</h3>
        <TabBar ariaLabel="界面材质" className="w-auto" value={finish}
          items={[{ value: "plain", label: "素面" }, { value: "mist", label: "柔雾" }, { value: "glass", label: "玻璃" }]}
          onValueChange={(next: Finish) => { setFinish(next); updatePreference("finish", next); }} />
      </div>
      <div className="flex items-center justify-between gap-2">
        <span>减少动效</span>
        <ToggleSwitch ariaLabel="减少动效" checked={reduced} onCheckedChange={checked => {
          setReduced(checked);
          updatePreference("motion", checked ? "reduce" : "auto");
        }} />
      </div>
      <p className="text-xs leading-5 text-muted-foreground">仅调整导航和浮层的材质。系统开启减少动态效果或透明度时，优先遵循系统设置。</p>
    </section>
  );
}
