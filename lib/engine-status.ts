import type { EngineInfo } from "./types";

export function getEngineInfo(): EngineInfo {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (apiKey) {
    const model = process.env.AI_MODEL?.trim() || "gpt-4.1-mini";
    return {
      mode: "ai",
      model,
      label: "AI 已连接",
      hint: `由 ${model} 驱动，支持生成任意类型应用与自由对话修改。`,
    };
  }
  return {
    mode: "demo",
    model: "forma-demo-1",
    label: "演示引擎",
    hint: "当前无需密钥，提供 7 类可真实操作的应用；配置 AI_API_KEY 后解锁任意应用生成。",
  };
}
