"use client";



import { Check, FileSearch, Layers3, Search } from "lucide-react";

import type { KnowledgeConfig, ModelCatalog, RetrievalMethod } from "@/lib/rag";
import { Input, Select } from "@/components/ui/input";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { cn } from "@/lib/utils";

type Props = {
  value: KnowledgeConfig;
  catalog: ModelCatalog | null;
  onChange: (value: KnowledgeConfig) => void;
  showChunking?: boolean;
};

const methods: { value: RetrievalMethod; label: string; note: string; icon: typeof Search }[] = [
  { value: "vector", label: "向量检索", note: "擅长理解语义相近的表达", icon: Layers3 },
  { value: "fulltext", label: "全文检索", note: "适合专有名词与精确关键词", icon: FileSearch },
  { value: "hybrid", label: "混合检索", note: "融合语义与关键词结果", icon: Search }
];

export function RetrievalSettings({ value, catalog, onChange, showChunking = true }: Props) {
  const update = <K extends keyof KnowledgeConfig,>(key: K, next: KnowledgeConfig[K]) => onChange({ ...value, [key]: next });

  return (
    <div className="space-y-7">
      {showChunking ? (
        <section>
          <h3 className="text-sm font-semibold text-foreground">分段设置</h3>
          <p className="mt-1 text-xs text-muted-foreground">按自然段落切分，过长段落会继续按长度拆开。</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-muted-foreground">
              最大分段长度
              <Input
                type="number"
                min={200}
                max={4000}
                value={value.chunk_size}
                onChange={(event) => update("chunk_size", Number(event.target.value))}
                className="mt-1.5 h-10"
              />
            </label>
            <label className="text-xs font-medium text-muted-foreground">
              分段重叠长度
              <Input
                type="number"
                min={0}
                max={1000}
                value={value.chunk_overlap}
                onChange={(event) => update("chunk_overlap", Number(event.target.value))}
                className="mt-1.5 h-10"
              />
            </label>
          </div>
        </section>
      ) : null}

      <section>
        <h3 className="text-sm font-semibold text-foreground">索引方式</h3>
        <p className="mt-1 text-xs text-muted-foreground">DeepSeek 官方 API 暂无 Embedding，默认使用 Qwen。</p>
        <label className="mt-3 block text-xs font-medium text-muted-foreground">
          Embedding 模型
          <Select
            value={`${value.embedding_provider}::${value.embedding_model}`}
            onChange={(event) => {
              const [provider, model] = event.target.value.split("::");
              const selected = catalog?.embedding_models.find((item) => item.provider === provider && item.model === model);
              onChange({
                ...value,
                embedding_provider: provider,
                embedding_model: model,
                embedding_dimensions: selected?.dimensions ?? value.embedding_dimensions
              });
            }}
            className="mt-1.5 h-10"
          >
            {(catalog?.embedding_models ?? []).map((model) => (
              <option key={`${model.provider}-${model.model}`} value={`${model.provider}::${model.model}`}>
                {model.label}
                {model.available ? "" : " · 未配置，自动降级"}
              </option>
            ))}
            {!catalog ? (
              <option value={`${value.embedding_provider}::${value.embedding_model}`}>{value.embedding_model}</option>
            ) : null}
          </Select>
        </label>
      </section>

      <section>
        <h3 className="text-sm font-semibold text-foreground">检索设置</h3>
        <div className="mt-3 grid gap-2.5 sm:grid-cols-3">
          {methods.map((method) => {
            const Icon = method.icon;
            const selected = value.retrieval_method === method.value;
            return (
              <button
                key={method.value}
                type="button"
                onClick={() => update("retrieval_method", method.value)}
                className={cn(
                  "gs-hover-sweep relative min-h-28 rounded-xl border p-3.5 text-left transition-all",
                  selected
                    ? "border-primary bg-accent/70 shadow-sm ring-1 ring-primary/20"
                    : "border-border bg-card hover:border-primary/40 hover:bg-muted/40"
                )}
              >
                {selected ? <Check className="absolute right-3 top-3 h-4 w-4 text-primary" /> : null}
                <div
                  className={cn(
                    "inline-flex h-8 w-8 items-center justify-center rounded-lg",
                    selected ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground"
                  )}
                >
                  <Icon className="h-4 w-4" />
                </div>
                <span className="mt-3 block text-sm font-semibold text-foreground">{method.label}</span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{method.note}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="border-t border-border pt-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">Rerank 模型</h3>
            <p className="mt-1 text-xs text-muted-foreground">对召回候选重新排序，API 不可用时自动使用本地重排。</p>
          </div>
          <ToggleSwitch
            checked={value.rerank_enabled}
            onCheckedChange={(checked) => update("rerank_enabled", checked)}
            ariaLabel="启用 Rerank 模型"
          />
        </div>
        {value.rerank_enabled ? (
          <Select
            value={`${value.rerank_provider}::${value.rerank_model}`}
            onChange={(event) => {
              const [provider, model] = event.target.value.split("::");
              onChange({ ...value, rerank_provider: provider, rerank_model: model });
            }}
            className="mt-3 h-10"
          >
            {(catalog?.rerank_models ?? []).map((model) => (
              <option key={`${model.provider}-${model.model}`} value={`${model.provider}::${model.model}`}>
                {model.label}
                {model.available ? "" : " · 未配置，自动降级"}
              </option>
            ))}
            {!catalog ? (
              <option value={`${value.rerank_provider}::${value.rerank_model}`}>{value.rerank_model}</option>
            ) : null}
          </Select>
        ) : null}
      </section>

      <section className="grid gap-4 border-t border-border pt-5 sm:grid-cols-2">
        <label className="text-xs font-medium text-muted-foreground">
          Top K
          <div className="mt-2 flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={10}
              value={value.top_k}
              onChange={(event) => update("top_k", Number(event.target.value))}
              className="min-w-0 flex-1 accent-primary"
            />
            <Input
              type="number"
              min={1}
              max={20}
              value={value.top_k}
              onChange={(event) => update("top_k", Number(event.target.value))}
              className="h-9 w-16 text-center"
            />
          </div>
        </label>
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">Score 阈值</span>
            <ToggleSwitch
              checked={value.score_threshold_enabled}
              onCheckedChange={(checked) => update("score_threshold_enabled", checked)}
              ariaLabel="启用 Score 阈值"
            />
          </div>
          <div className="mt-2 flex items-center gap-3">
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              disabled={!value.score_threshold_enabled}
              value={value.score_threshold}
              onChange={(event) => update("score_threshold", Number(event.target.value))}
              className="min-w-0 flex-1 accent-primary disabled:opacity-40"
            />
            <span className="w-12 text-right font-mono text-sm font-medium text-foreground">
              {value.score_threshold.toFixed(2)}
            </span>
          </div>
        </div>
      </section>
    </div>
  );
}
