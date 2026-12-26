"use client";

import { useState } from "react";
import { ChevronRight, FileCode2 } from "lucide-react";
import { sandbox } from "@/lib/api";
import type { PRFile } from "./types";

function ChangedFile({ file }: { file: PRFile }) {
  const [expanded, setExpanded] = useState(Boolean(sandbox && file.patch));
  return (
    <div>
      <button
        type="button"
        aria-expanded={file.patch ? expanded : undefined}
        disabled={!file.patch}
        onClick={() => setExpanded(open => !open)}
        className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs enabled:hover:bg-muted focus-visible:-outline-offset-2"
      >
        {file.patch
          ? <ChevronRight className={`h-4 w-4 shrink-0 transition-transform ${expanded ? "rotate-90" : ""}`} />
          : <FileCode2 className="h-4 w-4 shrink-0 text-muted-foreground" />}
        <span className="flex-1 break-all font-mono">{file.filename}</span>
        <span className="font-mono text-success">+{file.additions}</span>
        <span className="font-mono text-danger">−{file.deletions}</span>
      </button>
      {expanded && file.patch && (
        <pre tabIndex={0} aria-label={file.filename + " 的代码差异"} className="gs-enter max-h-80 overflow-auto whitespace-pre-wrap border-y bg-subtle py-1 font-mono text-[13px] leading-6">
          <code className="block [overflow-wrap:anywhere]">{file.patch.split("\n").map((line, index) => (
            <span key={index} className={`block min-h-6 px-3 ${line.startsWith("+") ? "bg-success-soft text-success"
              : line.startsWith("-") ? "bg-danger-soft text-danger" : line.startsWith("@@") ? "bg-muted text-muted-foreground" : ""}`}>{line}</span>
          ))}</code>
        </pre>
      )}
    </div>
  );
}

export function FileChanges({ files }: { files?: PRFile[] }) {
  if (!files?.length) return <p className="text-xs text-muted-foreground">暂无文件变更记录。</p>;
  return (
    <div className="min-w-0 divide-y overflow-hidden rounded-lg border">
      <div className="flex flex-wrap items-center justify-between gap-1 bg-muted px-3 py-2 text-xs text-muted-foreground">
        <span>变更文件 · {files.length}</span>
        {files.some(file => !file.patch) && <span>未返回补丁的文件仅显示统计</span>}
      </div>
      {files.map(file => <ChangedFile key={file.id || file.filename} file={file} />)}
    </div>
  );
}
