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
    <div className="min-w-0 space-y-6">
      {showChunking ? (
        <section>
          <h3 className="text-sm font-semibold text-foreground">分段设置</h3>
          <p className="mt-1 text-xs text-muted-foreground">分段长度以字符计，调整后仅影响新上传的资料。</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2">
            <label className="text-xs font-medium text-muted-foreground">
              最大分段长度
              <Input
                type="number"
                min={200}
                max={4000}
                value={value.chunk_size}
                onChange={(event) => update("chunk_size", Number(event.target.value))}
                className="mt-1.5 h-9 min-w-0"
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
                className="mt-1.5 h-9 min-w-0"
              />
            </label>
          </div>
        </section>
      ) : null}

      <section>
        <h3 className="text-sm font-semibold text-foreground">索引方式</h3>
        <p className="mt-1 text-xs text-muted-foreground">切换向量模型并保存后，将重新计算已有分段的向量。</p>
        <label className="mt-3 block text-xs font-medium text-muted-foreground">
          向量模型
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
            className="mt-1.5 h-9 min-w-0"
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
                aria-pressed={selected}
                onClick={() => update("retrieval_method", method.value)}
                className={cn(
                  "relative min-w-0 rounded-lg border p-3 text-left transition-colors",
                  selected
                    ? "border-primary bg-accent"
                    : "border-border bg-card hover:border-input hover:bg-muted"
                )}
              >
                {selected ? <Check className="absolute right-3 top-3 h-4 w-4 text-primary" /> : null}
                <span className="flex items-center gap-2 pr-5 text-sm font-semibold text-foreground">
                  <Icon className="h-4 w-4 shrink-0" />{method.label}
                </span>
                <span className="mt-1 block text-xs leading-5 text-muted-foreground">{method.note}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="border-t border-border pt-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-foreground">重排模型</h3>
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
            aria-label="重排模型"
            value={`${value.rerank_provider}::${value.rerank_model}`}
            onChange={(event) => {
              const [provider, model] = event.target.value.split("::");
              onChange({ ...value, rerank_provider: provider, rerank_model: model });
            }}
            className="mt-3 h-9 min-w-0"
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
        <div className="min-w-0 text-xs font-medium text-muted-foreground">
          Top K · 最大召回条数
          <div className="mt-2 flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={20}
              value={value.top_k}
              onChange={(event) => update("top_k", Number(event.target.value))}
              aria-label="调整 Top K"
              className="min-w-0 flex-1 accent-primary"
            />
            <Input
              type="number"
              min={1}
              max={20}
              value={value.top_k}
              onChange={(event) => update("top_k", Number(event.target.value))}
              aria-label="Top K 数值"
              className="h-9 w-20 text-center"
            />
          </div>
        </div>
        <div>
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-muted-foreground">检索分数阈值</span>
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
              aria-label="调整检索分数阈值"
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
