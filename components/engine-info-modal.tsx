"use client";

import { Check, Copy, Sparkles } from "lucide-react";
import { useEffect, useState } from "react";
import type { EngineInfo } from "@/lib/types";
import { Modal } from "./modal";

const ENV_EXAMPLE = `# .env.local
AI_API_KEY=sk-your-key
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4.1-mini`;

export function EngineInfoModal({
  open,
  onClose,
  engine,
}: {
  open: boolean;
  onClose: () => void;
  engine: EngineInfo;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!open) setCopied(false);
  }, [open]);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(ENV_EXAMPLE);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      setCopied(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} labelledBy="engine-modal-title" className="engine-modal">
      <div className="modal-kicker">
        <Sparkles size={14} />
        生成引擎
      </div>
      <h2 id="engine-modal-title" className="modal-title">
        {engine.mode === "ai" ? "AI 已经就位。" : "现在由演示引擎驱动。"}
      </h2>
      <p className="modal-copy">
        {engine.mode === "ai"
          ? `当前使用 ${engine.model}。它会先规划产品结构，再编写完整应用，并经过静态校验后放进预览。`
          : "没有模型密钥也可以完整体验：演示引擎内置 7 套可真实操作的应用模板，任何操作都会保存。它适合验证交互，但不能像大模型一样理解任意需求。"}
      </p>

      {engine.mode === "demo" ? (
        <>
          <div className="engine-steps">
            <div className="engine-step">
              <span>01</span>
              <div>
                <b>在项目根目录创建 .env.local</b>
                <p>填入任意 OpenAI 兼容的模型服务。密钥只保存在服务端。</p>
              </div>
            </div>
            <div className="engine-step">
              <span>02</span>
              <div>
                <b>重启开发服务器</b>
                <p>
                  执行 <code>npm run dev</code>。顶部状态会从「演示引擎」变成「AI
                  已连接」。
                </p>
              </div>
            </div>
          </div>
          <div className="env-code">
            <pre>{ENV_EXAMPLE}</pre>
            <button type="button" className="icon-button env-copy" onClick={copy} aria-label="复制环境变量示例">
              {copied ? <Check size={16} /> : <Copy size={16} />}
            </button>
          </div>
          <p className="modal-footnote">
            也支持 DeepSeek、通义千问、OpenRouter 等兼容服务；按服务商文档修改{" "}
            <code>AI_BASE_URL</code> 与 <code>AI_MODEL</code> 即可。
          </p>
        </>
      ) : (
        <div className="engine-connected">
          <span className="status-dot" />
          已连接 · {engine.model}
        </div>
      )}
    </Modal>
  );
}
