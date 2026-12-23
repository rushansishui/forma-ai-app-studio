"use client";

import { ArrowUp, LoaderCircle, Sparkles } from "lucide-react";
import { useEffect, useRef } from "react";
import type { EngineInfo } from "@/lib/types";

export function PromptComposer({
  value,
  onChange,
  onSubmit,
  busy,
  engine,
  pulse,
}: {
  value: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  busy: boolean;
  engine: EngineInfo;
  pulse: boolean;
}) {
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const canSubmit = value.trim().length >= 4 && !busy;

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(Math.max(element.scrollHeight, 110), 230)}px`;
  }, [value]);

  return (
    <div id="composer" className={`prompt-block ${pulse ? "prompt-block-pulse" : ""}`}>
      <div className="prompt-card">
        <label htmlFor="prompt-input" className="sr-only">
          描述你想做的应用
        </label>
        <textarea
          id="prompt-input"
          ref={textareaRef}
          value={value}
          onChange={(event) => onChange(event.target.value)}
          onKeyDown={(event) => {
            if (
              event.key === "Enter" &&
              !event.shiftKey &&
              !event.nativeEvent.isComposing
            ) {
              event.preventDefault();
              if (canSubmit) onSubmit();
            }
          }}
          maxLength={2000}
          placeholder="例如：做一个周末快闪活动的报名页，能展示场次、收集报名，还能生成电子票…"
          aria-describedby="prompt-hint"
          disabled={busy}
        />
        <div className="prompt-footer">
          <div className="prompt-hint" id="prompt-hint">
            <span className="prompt-hint-icon">
              <Sparkles size={14} />
            </span>
            <span>
              {engine.mode === "ai" ? (
                <>由 {engine.model} 生成，描述越具体越贴近你</>
              ) : (
                <>Enter 生成 · 可体验 7 类真实应用</>
              )}
            </span>
          </div>
          <div className="prompt-actions">
            <span className="prompt-count">{value.length}/2000</span>
            <button
              type="button"
              className="prompt-submit"
              onClick={onSubmit}
              disabled={!canSubmit}
              aria-label={busy ? "正在创建应用" : "开始生成应用"}
            >
              {busy ? (
                <LoaderCircle size={18} className="spin" />
              ) : (
                <ArrowUp size={19} strokeWidth={2.4} />
              )}
              <span>{busy ? "正在创建…" : "开始生成"}</span>
            </button>
          </div>
        </div>
      </div>
      <div className="prompt-meta">
        <span>不需要注册</span>
        <i />
        <span>立即生成可交互预览</span>
        <i />
        <span>数据保存在你的应用里</span>
      </div>
    </div>
  );
}
