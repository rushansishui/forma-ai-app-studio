import type { ProjectStatus } from "./types";

export function cn(...parts: Array<string | false | null | undefined>) {
  return parts.filter(Boolean).join(" ");
}

export function escapeHtml(value: unknown): string {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function formatRelativeTime(iso: string, now = Date.now()): string {
  const timestamp = new Date(iso).getTime();
  if (!Number.isFinite(timestamp)) return "刚刚";
  const seconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (seconds < 45) return "刚刚";
  if (seconds < 3600) return `${Math.floor(seconds / 60)} 分钟前`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} 小时前`;
  if (seconds < 86400 * 7) return `${Math.floor(seconds / 86400)} 天前`;
  return new Date(timestamp).toLocaleDateString("zh-CN", {
    month: "short",
    day: "numeric",
  });
}

export function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleTimeString("zh-CN", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

export function statusLabel(status: ProjectStatus): string {
  switch (status) {
    case "draft":
      return "待生成";
    case "generating":
      return "生成中";
    case "error":
      return "需要处理";
    default:
      return "可预览";
  }
}

/**
 * Only allow names that are safe to splice into generated template HTML.
 * Letters (incl. CJK), numbers, spaces and a few typographic separators.
 */
export function sanitizeAppName(value: string, fallback = "我的应用"): string {
  const cleaned = value
    .replace(/[“”"「」《》【】]/g, "")
    .replace(/[^\p{L}\p{N} ·&\-]/gu, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 22);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function stripCodeFences(input: string): string {
  let value = input.trim();
  const fenced = value.match(/^```(?:html|HTML)?\s*([\s\S]*?)\s*```$/);
  if (fenced) value = fenced[1].trim();
  // Some models add a short sentence before/after the document.
  const documentStart = value.search(/<!doctype\s+html|<html[\s>]/i);
  if (documentStart > 0) value = value.slice(documentStart);
  const closingIndex = value.toLowerCase().lastIndexOf("</html>");
  if (closingIndex !== -1) value = value.slice(0, closingIndex + 7);
  return value.trim();
}

export function truncate(value: string, max = 100): string {
  const cleaned = value.replace(/\s+/g, " ").trim();
  return cleaned.length > max ? `${cleaned.slice(0, max - 1)}…` : cleaned;
}
