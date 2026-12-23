"use client";

import {
  ArrowUp,
  ArrowUpRight,
  Check,
  CircleAlert,
  CircleCheck,
  CircleHelp,
  Cloud,
  Code2,
  Copy,
  CornerDownLeft,
  Database,
  Download,
  Eye,
  ExternalLink,
  Globe2,
  History,
  Info,
  Link2,
  LoaderCircle,
  Maximize2,
  Minus,
  Monitor,
  RefreshCw,
  Rocket,
  RotateCcw,
  Share2,
  Smartphone,
  Sparkles,
  Tablet,
  Trash2,
} from "lucide-react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { FOLLOW_UP_IDEAS_DEMO } from "@/lib/template-meta";
import { buildPreviewDocument } from "@/lib/preview-bridge";
import type {
  EngineInfo,
  Message,
  ProjectWithDetails,
  StreamEvent,
  Version,
} from "@/lib/types";
import {
  cn,
  formatBytes,
  formatClock,
  formatRelativeTime,
  statusLabel,
} from "@/lib/utils";
import { EngineInfoModal } from "./engine-info-modal";
import { BrandMark } from "./logo";
import { Modal } from "./modal";

type Tab = "preview" | "code" | "data" | "history";
type ViewportKind = "desktop" | "tablet" | "mobile";
type MobileView = "chat" | "preview";

interface ProgressState {
  kind: "initial" | "update";
  stage: string;
  detail: string;
  seen: string[];
  prompt: string;
}

interface NoticeState {
  message: string;
  retryPrompt: string | null;
  code?: string;
}

interface ToastState {
  text: string;
  kind: "success" | "error";
}

const BUILD_STEPS = [
  { key: "understanding", label: "理解想法" },
  { key: "planning", label: "规划结构" },
  { key: "building", label: "搭建应用" },
  { key: "checking", label: "校验与预览" },
];

const AI_FOLLOW_UP_IDEAS = [
  "让整体风格更活泼一点",
  "增加一个搜索或筛选功能",
  "优化移动端的小屏体验",
];

function stageIndex(stage: string): number {
  if (stage === "planning") return 1;
  if (stage === "building" || stage === "repairing") return 2;
  if (stage === "checking") return 3;
  return 0;
}

function buildPreview(code: string, data: Record<string, string>, appId: string) {
  return buildPreviewDocument({ code, data, appId, mode: "preview" });
}

function cleanIncomingData(input: unknown): Record<string, string> | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length > 120) return null;
  const clean: Record<string, string> = {};
  let total = 0;
  for (const [key, value] of entries) {
    if (typeof value !== "string" || key.length > 240 || value.length > 150 * 1024) {
      return null;
    }
    total += key.length + value.length;
    if (total > 512 * 1024) return null;
    clean[key] = value;
  }
  return clean;
}

function formatDateTime(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleString("zh-CN", {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}

/**
 * The server may run in UTC while the browser is in another timezone. Rendering
 * a localized clock during SSR would therefore produce different text on
 * hydration, so only compute it after mount.
 */
function ClientClock({ iso }: { iso: string }) {
  const [label, setLabel] = useState("");
  useEffect(() => {
    setLabel(formatClock(iso));
  }, [iso]);
  return <span suppressHydrationWarning>{label}</span>;
}

function safeFilename(name: string, version: number) {
  const base = name.replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-+|-+$/g, "");
  return `${base || "forma-app"}-v${version}.html`;
}

function ChatMessageView({ message }: { message: Message }) {
  if (message.role === "user") {
    return (
      <div className="chat-msg chat-msg-user">
        <div className="user-bubble">{message.content}</div>
      </div>
    );
  }
  const isError = Boolean(message.meta?.error);
  const isHint = Boolean(message.meta?.hint);
  return (
    <div
      className={cn(
        "chat-msg chat-msg-agent",
        isError && "chat-msg-error",
        isHint && "chat-msg-hint",
      )}
    >
      <span className="agent-avatar" aria-hidden="true">
        <Sparkles size={14} />
      </span>
      <div className="agent-content">
        <div className="agent-label-row">
          <b>Forma</b>
          <ClientClock iso={message.createdAt} />
        </div>
        <p className="agent-text">{message.content}</p>
        {message.meta?.features && message.meta.features.length > 0 ? (
          <ul className="agent-features" aria-label="本次完成的内容">
            {message.meta.features.map((feature, index) => (
              <li key={`${feature}-${index}`}>
                <span>
                  <Check size={11} strokeWidth={3} />
                </span>
                {feature}
              </li>
            ))}
          </ul>
        ) : null}
      </div>
    </div>
  );
}

function PreviewSkeleton({
  initial,
  detail,
}: {
  initial: boolean;
  detail: string;
}) {
  return (
    <div className="preview-empty">
      <div className="skeleton-window">
        <div className="skeleton-chrome">
          <span>
            <i />
            <i />
            <i />
          </span>
          <em>preview · {initial ? "first draft" : "next version"}</em>
        </div>
        <div className="skeleton-body">
          <div className="skeleton-nav">
            <span className="skeleton-logo" />
            <span className="skeleton-links">
              <i />
              <i />
              <i />
            </span>
          </div>
          <div className="skeleton-hero">
            <div className="skeleton-copy">
              <span className="shimmer short" />
              <span className="shimmer title" />
              <span className="shimmer title second" />
              <span className="shimmer line" />
              <span className="shimmer line short-line" />
              <span className="skeleton-cta" />
            </div>
            <div className="skeleton-art">
              <span className="skeleton-art-one" />
              <span className="skeleton-art-two" />
              <span className="skeleton-art-three" />
            </div>
          </div>
          <div className="skeleton-cards">
            <div>
              <span className="skeleton-thumb" />
              <span className="shimmer line" />
              <span className="shimmer short" />
            </div>
            <div>
              <span className="skeleton-thumb" />
              <span className="shimmer line" />
              <span className="shimmer short" />
            </div>
            <div>
              <span className="skeleton-thumb" />
              <span className="shimmer line" />
              <span className="shimmer short" />
            </div>
          </div>
        </div>
      </div>
      <div className="preview-empty-caption">
        <span className="preview-empty-spinner">
          <LoaderCircle size={16} className="spin" />
        </span>
        <span>
          <b>{initial ? "第一版正在搭建中" : "正在准备新版本"}</b>
          <small>{detail || "完成后会自动出现在这里"}</small>
        </span>
      </div>
    </div>
  );
}

export function Builder({
  initialProject,
  engine,
}: {
  initialProject: ProjectWithDetails;
  engine: EngineInfo;
}) {
  const [project, setProject] = useState<ProjectWithDetails>(initialProject);
  const [nameDraft, setNameDraft] = useState(initialProject.name);
  const [savingName, setSavingName] = useState(false);
  const [input, setInput] = useState("");
  const [progress, setProgress] = useState<ProgressState | null>(null);
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [activeTab, setActiveTab] = useState<Tab>("preview");
  const [viewport, setViewport] = useState<ViewportKind>("desktop");
  const [mobileView, setMobileView] = useState<MobileView>(
    initialProject.code ? "preview" : "chat",
  );
  const [previewDoc, setPreviewDoc] = useState(() =>
    initialProject.code
      ? buildPreview(
          initialProject.code,
          initialProject.previewData,
          initialProject.id,
        )
      : "",
  );
  const [iframeKey, setIframeKey] = useState(0);
  const [previewSave, setPreviewSave] = useState<
    "idle" | "saving" | "saved" | "error"
  >(initialProject.code ? "saved" : "idle");
  const [toast, setToast] = useState<ToastState | null>(null);
  const [engineOpen, setEngineOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [shareBusy, setShareBusy] = useState(false);
  const [shareError, setShareError] = useState<string | null>(null);
  const [copied, setCopied] = useState<"link" | "code" | "data" | null>(null);
  const [origin, setOrigin] = useState("");
  const [resetOpen, setResetOpen] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [restoreTarget, setRestoreTarget] = useState<Version | null>(null);
  const [restoring, setRestoring] = useState(false);

  const chatScrollRef = useRef<HTMLDivElement>(null);
  const chatEndRef = useRef<HTMLDivElement>(null);
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const previewStageRef = useRef<HTMLDivElement>(null);
  const followInputRef = useRef<HTMLTextAreaElement>(null);
  const shareInputRef = useRef<HTMLInputElement>(null);
  const startedRef = useRef(false);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);

  const previewDataRef = useRef<Record<string, string>>(initialProject.previewData);
  const pendingDataRef = useRef<Record<string, string> | null>(null);
  const saveTimerRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const flushSaveRef = useRef<() => Promise<void>>(async () => {});
  const copiedTimerRef = useRef<number | null>(null);

  const busy = progress !== null;
  const demoOnlyProject = project.engine === "ai" && engine.mode !== "ai";
  const canChat = !demoOnlyProject;
  const lastRawMessage = project.messages[project.messages.length - 1];
  const serverError =
    lastRawMessage?.role === "assistant" && lastRawMessage.meta?.error
      ? lastRawMessage
      : null;
  const retryInfo: NoticeState | null = !busy
    ? (notice ??
      (serverError
        ? { message: serverError.content, retryPrompt: null }
        : null))
    : null;
  const visibleMessages = project.messages.filter((message) => !message.meta?.error);
  const currentStageIndex = progress ? stageIndex(progress.stage) : -1;
  const showPendingUser = Boolean(
    progress &&
      !(
        lastRawMessage?.role === "user" &&
        lastRawMessage.content === progress.prompt
      ),
  );
  const followIdeas =
    engine.mode === "ai" ? AI_FOLLOW_UP_IDEAS : FOLLOW_UP_IDEAS_DEMO;
  const publicUrl =
    project.published && project.slug && origin
      ? `${origin}/p/${project.slug}`
      : "";
  const dataBytes = useMemo(
    () => new TextEncoder().encode(JSON.stringify(project.previewData)).length,
    [project.previewData],
  );
  const dataKeys = Object.keys(project.previewData);
  const codeLines = useMemo(
    () => (project.code ? project.code.split("\n").length : 0),
    [project.code],
  );
  const headerSaveLabel = busy
    ? "构建中"
    : savingName || previewSave === "saving"
      ? "保存中…"
      : previewSave === "error"
        ? "保存失败"
        : "已保存";
  const headerSaveTone = busy
    ? "saving"
    : savingName || previewSave === "saving"
      ? "saving"
      : previewSave === "error"
        ? "error"
        : "saved";

  // Keep a ref in sync with the latest origin (needed for copy-link).
  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    setNameDraft(project.name);
    document.title = `${project.name} · 工作台 · Forma`;
  }, [project.name]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!busy) {
      setElapsed(0);
      return;
    }
    const interval = window.setInterval(() => setElapsed((value) => value + 1), 1000);
    return () => window.clearInterval(interval);
  }, [busy]);

  useEffect(() => {
    const element = followInputRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(Math.max(element.scrollHeight, 42), 132)}px`;
  }, [input]);

  useEffect(() => {
    const element = chatScrollRef.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [project.messages.length, progress?.detail, progress?.stage, progress?.kind, notice]);

  // Persist localStorage snapshots coming from the sandboxed preview iframe.
  const flushSave = useCallback(async () => {
    if (savingRef.current) return;
    const data = pendingDataRef.current;
    if (!data) return;
    pendingDataRef.current = null;
    savingRef.current = true;
    try {
      const response = await fetch(`/api/projects/${initialProject.id}/data`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(payload?.error?.message || "预览数据保存失败");
      }
      const payload = (await response.json().catch(() => null)) as
        | { updatedAt?: string }
        | null;
      setPreviewSave("saved");
      if (payload?.updatedAt) {
        setProject((previous) =>
          previous
            ? { ...previous, updatedAt: payload.updatedAt as string }
            : previous,
        );
      }
    } catch (error) {
      setPreviewSave("error");
      if (!pendingDataRef.current) pendingDataRef.current = data;
      setToast({
        text: error instanceof Error ? error.message : "预览数据保存失败",
        kind: "error",
      });
    } finally {
      savingRef.current = false;
      if (pendingDataRef.current) {
        if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = window.setTimeout(() => {
          saveTimerRef.current = null;
          void flushSaveRef.current();
        }, 280);
      }
    }
  }, [initialProject.id]);

  useEffect(() => {
    flushSaveRef.current = flushSave;
  }, [flushSave]);

  const scheduleSave = useCallback((data: Record<string, string>) => {
    pendingDataRef.current = data;
    setPreviewSave("saving");
    if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
    saveTimerRef.current = window.setTimeout(() => {
      saveTimerRef.current = null;
      void flushSaveRef.current();
    }, 420);
  }, []);

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== iframeRef.current?.contentWindow) return;
      const payload = event.data as
        | {
            source?: string;
            type?: string;
            appId?: string;
            storage?: string;
            data?: unknown;
          }
        | null
        | undefined;
      if (
        !payload ||
        payload.source !== "forma-preview" ||
        payload.appId !== initialProject.id ||
        payload.type !== "storage" ||
        payload.storage !== "localStorage"
      ) {
        return;
      }
      const clean = cleanIncomingData(payload.data);
      if (!clean) return;
      previewDataRef.current = clean;
      setProject((previous) =>
        previous ? { ...previous, previewData: clean } : previous,
      );
      scheduleSave(clean);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [initialProject.id, scheduleSave]);

  // Flush any pending snapshot when leaving the builder.
  useEffect(() => {
    const projectId = initialProject.id;
    return () => {
      if (saveTimerRef.current) window.clearTimeout(saveTimerRef.current);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      const data = pendingDataRef.current;
      if (data) {
        try {
          void fetch(`/api/projects/${projectId}/data`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ data }),
            keepalive: true,
          }).catch(() => {});
        } catch {
          // Best effort only.
        }
      }
    };
  }, [initialProject.id]);

  function adoptGeneratedProject(updated: ProjectWithDetails) {
    const preserved = previewDataRef.current;
    previewDataRef.current = preserved;
    setProject({ ...updated, previewData: preserved });
    setNameDraft(updated.name);
    setPreviewSave("saved");
    if (updated.code) {
      setPreviewDoc(buildPreview(updated.code, preserved, updated.id));
      setIframeKey((key) => key + 1);
      setActiveTab("preview");
      setMobileView("preview");
    }
  }

  function adoptProjectFromServer(updated: ProjectWithDetails) {
    previewDataRef.current = updated.previewData;
    pendingDataRef.current = null;
    setProject(updated);
    setNameDraft(updated.name);
    setPreviewSave("saved");
    if (updated.code) {
      setPreviewDoc(buildPreview(updated.code, updated.previewData, updated.id));
      setIframeKey((key) => key + 1);
    }
  }

  async function pollExistingGeneration(): Promise<void> {
    if (busyRef.current) return;
    busyRef.current = true;
    setNotice(null);
    setProgress({
      kind: project.code ? "update" : "initial",
      stage: "understanding",
      detail: "正在恢复进行中的生成任务…",
      seen: [],
      prompt:
        project.messages.filter((message) => message.role === "user").at(-1)
          ?.content ?? project.prompt,
    });
    let finished = false;
    try {
      for (let attempt = 0; attempt < 80; attempt += 1) {
        if (!mountedRef.current) return;
        await new Promise((resolve) => window.setTimeout(resolve, 1500));
        if (!mountedRef.current) return;
        const response = await fetch(`/api/projects/${initialProject.id}`, {
          cache: "no-store",
        });
        if (!response.ok) continue;
        const payload = (await response.json()) as { project?: ProjectWithDetails };
        const latest = payload.project;
        if (!latest || latest.status === "generating") continue;
        finished = true;
        adoptProjectFromServer(latest);
        const last = latest.messages[latest.messages.length - 1];
        const failure = last?.role === "assistant" && last.meta?.error;
        const hint = last?.role === "assistant" && last.meta?.hint;
        if (failure) {
          setNotice({
            message: last.content,
            retryPrompt: null,
            code: last.meta?.code,
          });
        } else {
          setNotice(null);
          if (!hint) {
            setToast({
              text: latest.code
                ? `已为你取回最新的 v${latest.version}`
                : "生成完成",
              kind: "success",
            });
          }
        }
        if (latest.code) {
          setActiveTab("preview");
          setMobileView("preview");
        }
        return;
      }
      if (mountedRef.current) {
        setNotice({
          message: "生成等待时间较长，任务可能仍在后台进行。请稍后再试或刷新页面查看。",
          retryPrompt: null,
          code: "POLL_TIMEOUT",
        });
      }
    } catch {
      if (mountedRef.current) {
        setNotice({
          message: "暂时无法读取生成进度，请检查网络后重试。",
          retryPrompt: null,
          code: "POLL_FAILED",
        });
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setProgress(null);
      if (!finished) {
        // Keep any existing error message state untouched.
      }
    }
  }

  async function runGeneration(promptArg?: string) {
    if (busyRef.current) return;
    const followUp = Boolean(project.code);
    let runPrompt = promptArg?.trim() ?? "";
    if (promptArg !== undefined) {
      if (runPrompt.length < 2) {
        setToast({ text: "再多说一点你想怎么改吧。", kind: "error" });
        return;
      }
      if (!canChat) {
        setToast({
          text: "这个应用由 AI 生成，请配置模型密钥后再继续修改。",
          kind: "error",
        });
        return;
      }
    } else {
      const lastUser = [...project.messages]
        .reverse()
        .find((message) => message.role === "user");
      runPrompt = lastUser?.content ?? project.prompt;
    }

    busyRef.current = true;
    setNotice(null);
    setActiveTab("preview");
    setMobileView("chat");
    if (promptArg !== undefined) setInput("");
    setProgress({
      kind: followUp ? "update" : "initial",
      stage: "understanding",
      detail: followUp
        ? "正在理解本轮修改，并检查对现有功能的影响"
        : "正在准备理解你的想法",
      seen: [],
      prompt: followUp ? runPrompt : project.prompt,
    });

    try {
      await flushSaveRef.current();
      const response = await fetch(`/api/projects/${initialProject.id}/generate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(promptArg !== undefined ? { prompt: runPrompt } : {}),
      });

      if (response.status === 409) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string; code?: string } }
          | null;
        if (payload?.error?.code === "GENERATION_IN_PROGRESS") {
          busyRef.current = false;
          setProgress(null);
          await pollExistingGeneration();
          return;
        }
        throw new Error(payload?.error?.message || "生成请求被拒绝，请稍后重试。");
      }

      if (!response.ok || !response.body) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(payload?.error?.message || "生成请求失败，请稍后重试。");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let terminal = false;

      const handleEvent = (event: StreamEvent) => {
        if (event.type === "stage") {
          setProgress((previous) =>
            previous
              ? {
                  ...previous,
                  stage: event.stage,
                  detail: event.detail,
                  seen: previous.seen.includes(event.stage)
                    ? previous.seen
                    : [...previous.seen, event.stage],
                }
              : previous,
          );
          return;
        }
        if (event.type === "done") {
          terminal = true;
          const startVersion = project.version;
          adoptGeneratedProject(event.project);
          setNotice(null);
          setToast({
            text:
              event.project.version > Math.max(startVersion, 1)
                ? `已更新到 v${event.project.version}`
                : "第一版已经生成，可以直接预览",
            kind: "success",
          });
          return;
        }
        if (event.type === "error") {
          terminal = true;
          const preservedError = {
            message: event.message,
            retryPrompt: null as string | null,
            code: event.code,
          };
          if (event.retryable) setNotice(preservedError);
          else setNotice(null);
          setProject((previous) => ({
            ...event.project,
            previewData: previous.previewData,
          }));
          if (event.retryable) {
            setToast({ text: "这次生成没有完成，可以在对话里重试。", kind: "error" });
          }
          return;
        }
      };

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        let newlineIndex = buffer.indexOf("\n");
        while (newlineIndex >= 0) {
          const line = buffer.slice(0, newlineIndex).trim();
          buffer = buffer.slice(newlineIndex + 1);
          if (line) {
            try {
              handleEvent(JSON.parse(line) as StreamEvent);
            } catch {
              // Ignore a malformed line; the server emits one JSON object per line.
            }
          }
          newlineIndex = buffer.indexOf("\n");
        }
      }
      const tail = buffer.trim();
      if (tail) {
        try {
          handleEvent(JSON.parse(tail) as StreamEvent);
        } catch {
          // Ignore trailing partial data.
        }
      }
      if (!terminal) {
        throw new Error("生成连接意外中断，请重试；已保存的版本不会受影响。");
      }
    } catch (error) {
      if (mountedRef.current) {
        setNotice({
          message:
            error instanceof Error ? error.message : "生成失败，请稍后重试。",
          retryPrompt: promptArg ?? null,
          code: "CLIENT_GENERATION_ERROR",
        });
        if (promptArg) {
          setInput((current) => current || promptArg);
        }
      }
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setProgress(null);
    }
  }

  // Kick off the first generation created on the home page, or recover a task
  // if the page was refreshed while it was still running.
  useEffect(() => {
    if (startedRef.current) return;
    startedRef.current = true;
    if (initialProject.status === "draft") {
      void runGeneration();
    } else if (initialProject.status === "generating") {
      void pollExistingGeneration();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveName() {
    if (savingName) return;
    const next = nameDraft.trim();
    if (next === project.name) {
      setNameDraft(project.name);
      return;
    }
    if (next.length < 2) {
      setNameDraft(project.name);
      setToast({ text: "应用名称需要 2–22 个字符。", kind: "error" });
      return;
    }
    setSavingName(true);
    try {
      const response = await fetch(`/api/projects/${initialProject.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: next }),
      });
      const payload = (await response.json().catch(() => null)) as
        | {
            project?: { name?: string; updatedAt?: string };
            error?: { message?: string };
          }
        | null;
      if (!response.ok || !payload?.project?.name) {
        throw new Error(payload?.error?.message || "应用名称保存失败。");
      }
      setProject((previous) =>
        previous
          ? {
              ...previous,
              name: payload.project?.name as string,
              updatedAt: payload.project?.updatedAt ?? previous.updatedAt,
            }
          : previous,
      );
      setNameDraft(payload.project.name);
    } catch (error) {
      setNameDraft(project.name);
      setToast({
        text: error instanceof Error ? error.message : "应用名称保存失败。",
        kind: "error",
      });
    } finally {
      setSavingName(false);
    }
  }

  function submitFollowUp() {
    if (busyRef.current || !canChat) return;
    const text = input.trim();
    if (text.length < 2) {
      setToast({ text: "再多说一点你想怎么改吧。", kind: "error" });
      return;
    }
    void runGeneration(text);
  }

  function useIdea(idea: string) {
    setInput(idea);
    window.requestAnimationFrame(() => {
      followInputRef.current?.focus();
      followInputRef.current?.setSelectionRange(idea.length, idea.length);
    });
  }

  function switchTab(tab: Tab) {
    if (tab !== "preview" && !project.code) return;
    setActiveTab(tab);
    setMobileView("preview");
  }

  function reloadPreview() {
    if (!project.code || busyRef.current) return;
    try {
      iframeRef.current?.contentWindow?.postMessage(
        { source: "forma-host", type: "snapshot-request" },
        "*",
      );
    } catch {
      // Cross-origin postMessage can fail only in unusual environments.
    }
    window.setTimeout(() => {
      const latest = previewDataRef.current;
      setPreviewDoc(buildPreview(project.code as string, latest, project.id));
      setIframeKey((key) => key + 1);
      setPreviewSave("saved");
    }, 90);
  }

  async function copyText(text: string, kind: "link" | "code" | "data") {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(kind);
      if (copiedTimerRef.current) window.clearTimeout(copiedTimerRef.current);
      copiedTimerRef.current = window.setTimeout(() => setCopied(null), 1800);
    } catch {
      setToast({ text: "复制失败，请手动选择文本后复制。", kind: "error" });
    }
  }

  function downloadCode() {
    if (!project.code) return;
    const blob = new Blob([project.code], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = safeFilename(project.name, project.version);
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    setToast({ text: "HTML 文件已开始下载。", kind: "success" });
  }

  async function handlePublish(published: boolean) {
    if (shareBusy) return;
    setShareBusy(true);
    setShareError(null);
    try {
      const response = await fetch(
        `/api/projects/${initialProject.id}/publish`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ published }),
        },
      );
      const payload = (await response.json().catch(() => null)) as
        | {
            project?: { published: boolean; slug: string | null; updatedAt: string };
            error?: { message?: string };
          }
        | null;
      if (!response.ok || !payload?.project) {
        throw new Error(payload?.error?.message || "发布失败，请稍后重试。");
      }
      setProject((previous) =>
        previous
          ? {
              ...previous,
              published: payload.project?.published as boolean,
              slug: payload.project?.slug ?? previous.slug,
              updatedAt: payload.project?.updatedAt ?? previous.updatedAt,
            }
          : previous,
      );
      setToast({
        text: published ? "已发布，链接现在可以使用。" : "已取消发布。",
        kind: "success",
      });
    } catch (error) {
      setShareError(
        error instanceof Error ? error.message : "发布失败，请稍后重试。",
      );
    } finally {
      setShareBusy(false);
    }
  }

  async function confirmReset() {
    if (resetting || !project.code) return;
    setResetting(true);
    try {
      pendingDataRef.current = null;
      if (saveTimerRef.current) {
        window.clearTimeout(saveTimerRef.current);
        saveTimerRef.current = null;
      }
      // Let an already-running save finish before replacing it with an empty
      // snapshot, so the older write cannot win the race.
      let waited = 0;
      while (savingRef.current && waited < 3000) {
        await new Promise((resolve) => window.setTimeout(resolve, 60));
        waited += 60;
      }
      const response = await fetch(`/api/projects/${initialProject.id}/data`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data: {} }),
      });
      if (!response.ok) {
        const payload = (await response.json().catch(() => null)) as
          | { error?: { message?: string } }
          | null;
        throw new Error(payload?.error?.message || "数据清空失败，请稍后重试。");
      }
      previewDataRef.current = {};
      setProject((previous) => ({ ...previous, previewData: {} }));
      setPreviewDoc(buildPreview(project.code, {}, project.id));
      setIframeKey((key) => key + 1);
      setPreviewSave("saved");
      setResetOpen(false);
      setActiveTab("preview");
      setMobileView("preview");
      setToast({ text: "预览数据已清空，应用已恢复初始状态。", kind: "success" });
    } catch (error) {
      setToast({
        text: error instanceof Error ? error.message : "数据清空失败。",
        kind: "error",
      });
    } finally {
      setResetting(false);
    }
  }

  async function confirmRestore() {
    if (!restoreTarget || restoring) return;
    setRestoring(true);
    try {
      await flushSaveRef.current();
      const response = await fetch(`/api/projects/${initialProject.id}/restore`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ versionId: restoreTarget.id }),
      });
      const payload = (await response.json().catch(() => null)) as
        | { project?: ProjectWithDetails; error?: { message?: string } }
        | null;
      if (!response.ok || !payload?.project) {
        throw new Error(payload?.error?.message || "版本恢复失败，请稍后重试。");
      }
      adoptGeneratedProject(payload.project);
      setRestoreTarget(null);
      setNotice(null);
      setToast({
        text: `已恢复到 v${restoreTarget.number}，并保存为最新的 v${payload.project.version}`,
        kind: "success",
      });
    } catch (error) {
      setToast({
        text: error instanceof Error ? error.message : "版本恢复失败。",
        kind: "error",
      });
    } finally {
      setRestoring(false);
    }
  }

  function openShare() {
    setShareError(null);
    setCopied(null);
    setShareOpen(true);
  }

  function retryLast() {
    if (busyRef.current) return;
    void runGeneration(retryInfo?.retryPrompt ?? undefined);
  }

  const stepSkipPlanning = progress?.kind === "update" && currentStageIndex > 1;

  return (
    <div className={cn("builder", `mobile-view-${mobileView}`)}>
      <header className="builder-header">
        <div className="builder-header-left">
          <Link href="/" className="builder-back" aria-label="返回 Forma 工作台">
            <BrandMark size={30} />
            <span className="builder-brand-word">forma</span>
          </Link>
          <span className="header-divider" aria-hidden="true" />
          <span className="builder-project-icon" aria-hidden="true">
            {project.icon}
          </span>
          <input
            className="builder-name-input"
            value={nameDraft}
            onChange={(event) => setNameDraft(event.target.value)}
            onBlur={() => void saveName()}
            onKeyDown={(event) => {
              if (event.key === "Enter") {
                event.currentTarget.blur();
              } else if (event.key === "Escape") {
                setNameDraft(project.name);
                event.currentTarget.blur();
              }
            }}
            aria-label="应用名称"
            maxLength={22}
            disabled={progress?.kind === "initial"}
          />
          <span
            className={cn("builder-save-note", `is-${headerSaveTone}`)}
            title="应用变更与预览数据都会自动保存"
          >
            <i />
            <span className="save-label">{headerSaveLabel}</span>
          </span>
        </div>

        <div className="builder-mobile-switch" role="tablist" aria-label="切换对话或应用">
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === "chat"}
            className={mobileView === "chat" ? "is-active" : ""}
            onClick={() => setMobileView("chat")}
          >
            对话
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === "preview"}
            className={mobileView === "preview" ? "is-active" : ""}
            onClick={() => setMobileView("preview")}
          >
            应用
          </button>
        </div>

        <div className="builder-header-right">
          <button
            type="button"
            className="builder-engine"
            onClick={() => setEngineOpen(true)}
            title={engine.hint}
          >
            <span className={cn("engine-pill-dot", engine.mode === "ai" && "is-ai")} />
            {engine.label}
          </button>
          <button
            type="button"
            className={cn("builder-share-btn", project.published && "is-published")}
            onClick={openShare}
          >
            {project.published ? <Globe2 size={14} /> : <Share2 size={14} />}
            <span className="share-label">{project.published ? "已发布" : "分享"}</span>
          </button>
        </div>
      </header>

      <div className="builder-body">
        <aside className="chat-pane" aria-label="与 Forma 智能体对话">
          <div className="chat-head">
            <div className="chat-agent-id">
              <span className="agent-avatar" aria-hidden="true">
                <Sparkles size={15} />
              </span>
              <span>
                <b>Forma 智能体</b>
                <small>
                  {engine.mode === "ai"
                    ? engine.model
                    : "演示引擎 · 理解需求，搭建真实应用"}
                </small>
              </span>
            </div>
            <button
              type="button"
              className="chat-head-button"
              onClick={() => setEngineOpen(true)}
              aria-label="查看生成引擎信息"
              title={engine.hint}
            >
              <CircleHelp size={17} />
            </button>
          </div>

          <div className="chat-scroll" ref={chatScrollRef}>
            <div className="chat-day">
              <span>项目对话</span>
            </div>

            {visibleMessages.map((message) => (
              <ChatMessageView key={message.id} message={message} />
            ))}

            {showPendingUser && progress ? (
              <div className="chat-msg chat-msg-user">
                <div className="user-bubble">{progress.prompt}</div>
              </div>
            ) : null}

            {progress ? (
              <div className="chat-msg chat-msg-agent">
                <span className="agent-avatar" aria-hidden="true">
                  <Sparkles size={14} />
                </span>
                <div className="agent-content">
                  <div className="generation-card" aria-live="polite">
                    <div className="generation-head">
                      <span className="generation-kicker">
                        {progress.stage === "repairing"
                          ? "SELF CHECKING"
                          : progress.kind === "initial"
                            ? "BUILDING FIRST DRAFT"
                            : "REVISING APP"}
                      </span>
                      <span className="generation-elapsed">
                        {Math.floor(elapsed / 60)}:
                        {String(elapsed % 60).padStart(2, "0")}
                      </span>
                    </div>
                    <h2 className="generation-title">
                      {progress.stage === "repairing"
                        ? "发现细节需要修正，正在自动修复"
                        : progress.kind === "initial"
                          ? "正在把想法变成第一版"
                          : "正在把这轮修改写进应用"}
                    </h2>
                    <ol className="generation-steps">
                      {BUILD_STEPS.map((step, index) => {
                        const skipped =
                          step.key === "planning" && stepSkipPlanning;
                        const state = skipped
                          ? "skipped"
                          : index < currentStageIndex
                            ? "done"
                            : index === currentStageIndex
                              ? "active"
                              : "pending";
                        return (
                          <li
                            key={step.key}
                            className={`generation-step is-${state}`}
                            data-state={state}
                          >
                            <span className="step-marker" aria-hidden="true">
                              {state === "done" ? (
                                <Check size={12} strokeWidth={3} />
                              ) : state === "active" ? (
                                <LoaderCircle size={13} className="spin" />
                              ) : state === "skipped" ? (
                                <Minus size={12} />
                              ) : (
                                <i />
                              )}
                            </span>
                            {step.label}
                          </li>
                        );
                      })}
                    </ol>
                    <div className="generation-detail">
                      <span className="generation-pulse" aria-hidden="true" />
                      {progress.detail || "正在思考下一步…"}
                    </div>
                  </div>
                </div>
              </div>
            ) : null}

            {retryInfo ? (
              <div className="retry-banner" role="alert">
                <CircleAlert size={18} />
                <div>
                  <b>这一步没有完成</b>
                  <p>{retryInfo.message}</p>
                </div>
                <button type="button" onClick={retryLast} disabled={busy}>
                  <RotateCcw size={14} />
                  重试
                </button>
              </div>
            ) : null}

            {!busy && !retryInfo && visibleMessages.length === 0 && project.code ? (
              <div className="chat-empty">
                <span className="chat-empty-mark">
                  <Sparkles size={20} />
                </span>
                <h3>这是一个已经可以用的版本。</h3>
                <p>去右侧点点看，数据会自动保存。想调整什么，直接在下面告诉我就好。</p>
              </div>
            ) : null}
            <div ref={chatEndRef} />
          </div>

          <div className="chat-bottom">
            {project.code && !busy ? (
              canChat ? (
                <div className="chat-ideas" aria-label="修改建议">
                  <span className="chat-ideas-label">
                    {engine.mode === "ai" ? "继续调整" : "试试这样改"}
                  </span>
                  {followIdeas.map((idea) => (
                    <button
                      key={idea}
                      type="button"
                      className="chat-idea"
                      onClick={() => useIdea(idea)}
                    >
                      {idea}
                    </button>
                  ))}
                </div>
              ) : (
                <div className="chat-engine-warning">
                  <Info size={14} />
                  <span>
                    这个应用由 AI 创建；当前服务未配置模型，暂时不能继续对话修改。你仍然可以在预览里操作和回退历史版本。
                  </span>
                </div>
              )
            ) : null}

            {!demoOnlyProject && engine.mode === "demo" && project.code ? (
              <p className="chat-mode-hint">
                演示引擎可改名称与主色；接入真实模型后，功能修改也能写入应用。
                <button type="button" onClick={() => setEngineOpen(true)}>
                  查看方式
                </button>
              </p>
            ) : null}

            <div className="chat-composer-box">
              <label htmlFor="followup-input" className="sr-only">
                输入修改要求
              </label>
              <textarea
                id="followup-input"
                ref={followInputRef}
                value={input}
                onChange={(event) => setInput(event.target.value.slice(0, 1500))}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent.isComposing
                  ) {
                    event.preventDefault();
                    submitFollowUp();
                  }
                }}
                maxLength={1500}
                placeholder={
                  canChat
                    ? project.code
                      ? "想改什么？例如：加一个搜索功能，或把主色换成海蓝色…"
                      : "先描述你想调整的地方…"
                    : "配置模型后即可继续对话修改"
                }
                disabled={busy || !canChat}
                aria-describedby="followup-hint"
              />
              <button
                type="button"
                className="chat-send"
                onClick={submitFollowUp}
                disabled={busy || !canChat || input.trim().length < 2}
                aria-label="发送修改要求"
              >
                {busy ? (
                  <LoaderCircle size={17} className="spin" />
                ) : (
                  <ArrowUp size={18} strokeWidth={2.4} />
                )}
              </button>
            </div>
            <div className="chat-composer-foot" id="followup-hint">
              <span>
                <CornerDownLeft size={12} />
                Enter 发送 · Shift + Enter 换行
              </span>
              <span>{input.length}/1500</span>
            </div>
          </div>
        </aside>

        <section className="preview-pane" aria-label="应用预览与文件">
          <div className="preview-toolbar">
            <div className="preview-tabs" role="tablist" aria-label="应用视图">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "preview"}
                className={cn("preview-tab", activeTab === "preview" && "is-active")}
                onClick={() => switchTab("preview")}
                title="实时预览"
              >
                <Eye size={15} />
                <span className="tab-label">预览</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "code"}
                className={cn("preview-tab", activeTab === "code" && "is-active")}
                onClick={() => switchTab("code")}
                disabled={!project.code}
                title="查看源码"
              >
                <Code2 size={15} />
                <span className="tab-label">代码</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "data"}
                className={cn("preview-tab", activeTab === "data" && "is-active")}
                onClick={() => switchTab("data")}
                disabled={!project.code}
                title="查看应用数据"
              >
                <Database size={15} />
                <span className="tab-label">数据</span>
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === "history"}
                className={cn("preview-tab", activeTab === "history" && "is-active")}
                onClick={() => switchTab("history")}
                disabled={!project.code}
                title="版本历史"
              >
                <History size={15} />
                <span className="tab-label">历史</span>
                {project.version > 0 ? (
                  <span className="tab-count">{project.version}</span>
                ) : null}
              </button>
            </div>

            <div className="preview-controls">
              {activeTab === "preview" && project.code ? (
                <>
                  <div className="viewport-switch" role="group" aria-label="预览尺寸">
                    <button
                      type="button"
                      className={cn("viewport-button", viewport === "desktop" && "is-active")}
                      onClick={() => setViewport("desktop")}
                      aria-label="桌面预览"
                      aria-pressed={viewport === "desktop"}
                      title="桌面宽度"
                    >
                      <Monitor size={15} />
                    </button>
                    <button
                      type="button"
                      className={cn("viewport-button", viewport === "tablet" && "is-active")}
                      onClick={() => setViewport("tablet")}
                      aria-label="平板预览"
                      aria-pressed={viewport === "tablet"}
                      title="平板 · 820px"
                    >
                      <Tablet size={15} />
                    </button>
                    <button
                      type="button"
                      className={cn("viewport-button", viewport === "mobile" && "is-active")}
                      onClick={() => setViewport("mobile")}
                      aria-label="手机预览"
                      aria-pressed={viewport === "mobile"}
                      title="手机 · 390px"
                    >
                      <Smartphone size={15} />
                    </button>
                  </div>
                  <button
                    type="button"
                    className="tool-icon-button"
                    onClick={reloadPreview}
                    aria-label="重新载入预览"
                    title="重新载入预览"
                  >
                    <RefreshCw size={15} />
                  </button>
                  <button
                    type="button"
                    className="tool-icon-button"
                    onClick={() => {
                      previewStageRef.current?.requestFullscreen?.().catch(() => {});
                    }}
                    aria-label="全屏预览"
                    title="全屏预览"
                  >
                    <Maximize2 size={15} />
                  </button>
                </>
              ) : null}

              {activeTab === "code" && project.code ? (
                <>
                  <button
                    type="button"
                    className="tool-text-button"
                    onClick={() => void copyText(project.code as string, "code")}
                  >
                    {copied === "code" ? <Check size={14} /> : <Copy size={14} />}
                    {copied === "code" ? "已复制" : "复制"}
                  </button>
                  <button
                    type="button"
                    className="tool-text-button"
                    onClick={downloadCode}
                  >
                    <Download size={14} />
                    下载
                  </button>
                </>
              ) : null}

              {activeTab === "data" ? (
                <button
                  type="button"
                  className="tool-text-button"
                  onClick={() => void copyText(JSON.stringify(project.previewData, null, 2), "data")}
                  disabled={dataKeys.length === 0}
                >
                  {copied === "data" ? <Check size={14} /> : <Copy size={14} />}
                  {copied === "data" ? "已复制" : "复制 JSON"}
                </button>
              ) : null}
            </div>
          </div>

          <div className="preview-content">
            <div
              className={cn("preview-canvas", activeTab !== "preview" && "is-hidden")}
            >
              {project.code ? (
                <div
                  ref={previewStageRef}
                  className={`preview-stage viewport-${viewport}`}
                >
                  <iframe
                    ref={iframeRef}
                    key={iframeKey}
                    title={`${project.name} 实时预览`}
                    srcDoc={previewDoc}
                    sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
                    className="preview-frame"
                  />
                </div>
              ) : busy ? (
                <PreviewSkeleton
                  initial={progress?.kind === "initial"}
                  detail={progress?.detail ?? ""}
                />
              ) : (
                <div className="preview-empty preview-empty-error">
                  <div className="preview-error-art">
                    <CircleAlert size={28} />
                  </div>
                  <h2>{project.status === "error" ? "第一版还没搭好" : "预览会出现在这里"}</h2>
                  <p>
                    {project.status === "error"
                      ? "刚才的生成没有完成。可以回到左侧查看原因并重试。"
                      : "告诉 Forma 你想做什么，生成完成后就能直接操作。"}
                  </p>
                </div>
              )}
            </div>

            {activeTab === "code" && project.code ? (
              <div className="code-panel">
                <div className="code-meta-bar">
                  <span className="code-file-badge">
                    <Code2 size={14} />
                    index.html
                  </span>
                  <span>
                    {codeLines.toLocaleString("zh-CN")} 行 ·{" "}
                    {formatBytes(new TextEncoder().encode(project.code).length)}
                  </span>
                </div>
                <pre className="code-block" tabIndex={0}>
                  <code>
                    {project.code.split("\n").map((line, index) => (
                      <span className="code-line" key={index}>
                        <span className="code-line-no">{index + 1}</span>
                        <span className="code-line-text">{line || " "}</span>
                      </span>
                    ))}
                  </code>
                </pre>
              </div>
            ) : null}

            {activeTab === "data" ? (
              <div className="data-panel">
                <div className="data-inner">
                  <span className="section-kicker">APP DATA · LIVE</span>
                  <h2 className="panel-title">应用里产生的每一条数据，都在这里。</h2>
                  <p className="panel-lead">
                    Forma 把预览中的 localStorage 同步到服务器。刷新页面、重新打开应用，甚至发布后的访客操作，都会沿用这份数据。
                  </p>

                  <div className="data-stats">
                    <div className="data-stat">
                      <span>数据键</span>
                      <b>{dataKeys.length}</b>
                      <small>localStorage entries</small>
                    </div>
                    <div className="data-stat">
                      <span>占用空间</span>
                      <b>{formatBytes(dataBytes)}</b>
                      <small>序列化后的 JSON</small>
                    </div>
                    <div className="data-stat">
                      <span>保存状态</span>
                      <b className="data-stat-inline">
                        <i
                          className={cn(
                            "data-state-dot",
                            previewSave === "saving" && "is-saving",
                            previewSave === "error" && "is-error",
                          )}
                        />
                        {previewSave === "saving"
                          ? "正在保存…"
                          : previewSave === "error"
                            ? "保存失败"
                            : "已同步"}
                      </b>
                      <small>
                        <time suppressHydrationWarning>
                          {formatRelativeTime(project.updatedAt)}
                        </time>{" "}
                        更新
                      </small>
                    </div>
                  </div>

                  <div className="data-card">
                    <div className="data-card-head">
                      <div>
                        <b>localStorage 快照</b>
                        <span>格式化 JSON · 实时同步</span>
                      </div>
                      <button
                        type="button"
                        className="data-reset-button"
                        onClick={() => setResetOpen(true)}
                        disabled={dataKeys.length === 0 || busy}
                      >
                        <Trash2 size={14} />
                        重置全部数据
                      </button>
                    </div>
                    {dataKeys.length > 0 ? (
                      <pre className="data-json">
                        {JSON.stringify(project.previewData, null, 2)}
                      </pre>
                    ) : (
                      <div className="data-empty">
                        <span className="data-empty-icon">
                          <Database size={23} />
                        </span>
                        <b>还没有保存的数据</b>
                        <p>
                          切到「预览」，在应用里点一下、填个表单或添加一条记录，这里就会出现真实的持久化数据。
                        </p>
                        <button type="button" onClick={() => switchTab("preview")}>
                          去预览里试试
                          <ArrowUpRight size={14} />
                        </button>
                      </div>
                    )}
                  </div>
                  <p className="data-footnote">
                    数据以键值快照保存，最多 512 KB。重置数据不会删除应用代码或历史版本。
                  </p>
                </div>
              </div>
            ) : null}

            {activeTab === "history" ? (
              <div className="history-panel">
                <div className="history-inner">
                  <span className="section-kicker">VERSION HISTORY</span>
                  <h2 className="panel-title">每一次认真修改，都留了后路。</h2>
                  <p className="panel-lead">
                    每次生成或恢复都会保存一个完整快照。恢复旧版本会创建一个新版本，不会抹掉中间的历史。
                  </p>
                  <div className="version-list">
                    {project.versions.map((version) => {
                      const current = version.number === project.version;
                      return (
                        <article
                          className={cn("version-card", current && "is-current")}
                          key={version.id}
                        >
                          <span className="version-number">v{version.number}</span>
                          <div className="version-main">
                            <div className="version-title-row">
                              <b>{version.label}</b>
                              {current ? (
                                <span className="version-current">
                                  <span />
                                  当前版本
                                </span>
                              ) : null}
                              <time suppressHydrationWarning>
                                {formatDateTime(version.createdAt)}
                              </time>
                            </div>
                            <p>{version.summary}</p>
                            <span className="version-name">{version.name}</span>
                          </div>
                          <button
                            type="button"
                            className="version-restore"
                            disabled={current || busy}
                            onClick={() => setRestoreTarget(version)}
                            title={
                              current
                                ? "这就是当前版本"
                                : `将应用恢复为 v${version.number}`
                            }
                          >
                            <RotateCcw size={14} />
                            {current ? "正在使用" : "恢复此版本"}
                          </button>
                        </article>
                      );
                    })}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        </section>
      </div>

      <EngineInfoModal open={engineOpen} onClose={() => setEngineOpen(false)} engine={engine} />

      <Modal
        open={shareOpen}
        onClose={() => {
          if (!shareBusy) setShareOpen(false);
        }}
        labelledBy="share-title"
        className="share-modal"
      >
        <div className="modal-kicker">
          {project.published ? <Globe2 size={13} /> : <Share2 size={13} />}
          {project.published ? "公开链接" : "分享应用"}
        </div>
        <h2 id="share-title" className="modal-title">
          {project.published && project.slug
            ? "它已经准备好被体验了。"
            : "把它交给下一个人试试。"}
        </h2>
        {project.published && project.slug ? (
          <>
            <p className="modal-copy">
              公开链接已经生效。任何拿到它的人都可以直接打开应用；访客在应用里的操作也会自动保存。取消发布后，这个地址会立即失效。
            </p>
            <div className="share-link-row">
              <div className="share-link-field">
                <Link2 size={16} />
                <input
                  ref={shareInputRef}
                  readOnly
                  value={publicUrl}
                  aria-label="公开链接"
                  onFocus={(event) => event.currentTarget.select()}
                />
              </div>
              <button
                type="button"
                className="button-primary"
                onClick={() =>
                  void copyText(
                    publicUrl || `${origin}/p/${project.slug}`,
                    "link",
                  )
                }
              >
                {copied === "link" ? <Check size={15} /> : <Copy size={15} />}
                {copied === "link" ? "已复制" : "复制链接"}
              </button>
            </div>
            <div className="share-status-row">
              <span>
                <i />
                已公开发布
              </span>
              <span>
                {project.engine === "demo" ? "演示引擎" : "AI 生成"} · v{project.version}
              </span>
            </div>
            {shareError ? (
              <div className="share-error" role="alert">
                <CircleAlert size={15} />
                {shareError}
              </div>
            ) : null}
            <div className="modal-actions share-actions">
              <button
                type="button"
                className="button-text"
                onClick={() => void handlePublish(false)}
                disabled={shareBusy}
              >
                {shareBusy ? <LoaderCircle size={14} className="spin" /> : null}
                取消发布
              </button>
              <a
                className="button-primary"
                href={`/p/${project.slug}`}
                target="_blank"
                rel="noreferrer"
              >
                打开公开应用
                <ExternalLink size={14} />
              </a>
            </div>
          </>
        ) : (
          <>
            <p className="modal-copy">
              发布后会得到一个无需登录即可打开的公开链接。它会展示最新版本，访客的每次操作也会保存。
            </p>
            <div className="share-note">
              <Globe2 size={17} />
              <span>
                任何拿到链接的人都能访问。请只分享适合公开的内容，发布后也可以随时取消。
              </span>
            </div>
            <div className="share-mini-preview">
              <span className="share-mini-icon">{project.icon}</span>
              <span>
                <b>{project.name}</b>
                <small>
                  {project.description || "由 Forma 构建的可交互应用"} · v{project.version}
                </small>
              </span>
            </div>
            {shareError ? (
              <div className="share-error" role="alert">
                <CircleAlert size={15} />
                {shareError}
              </div>
            ) : null}
            <div className="modal-actions">
              <button
                type="button"
                className="button-secondary"
                onClick={() => setShareOpen(false)}
                disabled={shareBusy}
              >
                先不发布
              </button>
              <button
                type="button"
                className="button-primary"
                onClick={() => void handlePublish(true)}
                disabled={shareBusy || !project.code}
              >
                {shareBusy ? (
                  <LoaderCircle size={15} className="spin" />
                ) : (
                  <Rocket size={15} />
                )}
                {shareBusy ? "正在发布…" : "发布并生成链接"}
              </button>
            </div>
          </>
        )}
      </Modal>

      <Modal
        open={resetOpen}
        onClose={() => {
          if (!resetting) setResetOpen(false);
        }}
        labelledBy="reset-data-title"
        className="confirm-modal"
      >
        <div className="modal-kicker modal-kicker-danger">
          <Trash2 size={13} />
          重置数据
        </div>
        <h2 id="reset-data-title" className="modal-title">
          清空预览里保存的数据？
        </h2>
        <p className="modal-copy">
          应用本身、代码和所有历史版本都会保留，但你在预览里创建的记录会恢复为初始状态。这个操作无法撤销。
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => setResetOpen(false)}
            disabled={resetting}
          >
            先不清空
          </button>
          <button
            type="button"
            className="button-danger"
            onClick={() => void confirmReset()}
            disabled={resetting}
          >
            {resetting ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <Trash2 size={15} />
            )}
            {resetting ? "正在清空…" : "确认清空"}
          </button>
        </div>
      </Modal>

      <Modal
        open={Boolean(restoreTarget)}
        onClose={() => {
          if (!restoring) setRestoreTarget(null);
        }}
        labelledBy="restore-title"
        className="confirm-modal"
      >
        <div className="modal-kicker">
          <History size={13} />
          版本历史
        </div>
        <h2 id="restore-title" className="modal-title">
          恢复到 v{restoreTarget?.number}？
        </h2>
        <p className="modal-copy">
          {restoreTarget?.summary
            ? `「${restoreTarget.summary}」`
            : "这个版本的内容会覆盖当前代码与主题配置。"}
          <br />
          当前版本不会被删除，而是会作为新的最新版本保存下来。预览里已有的应用数据保持不变。
        </p>
        <div className="modal-actions">
          <button
            type="button"
            className="button-secondary"
            onClick={() => setRestoreTarget(null)}
            disabled={restoring}
          >
            保持现状
          </button>
          <button
            type="button"
            className="button-primary"
            onClick={() => void confirmRestore()}
            disabled={restoring}
          >
            {restoring ? (
              <LoaderCircle size={15} className="spin" />
            ) : (
              <RotateCcw size={15} />
            )}
            {restoring ? "正在恢复…" : "恢复这个版本"}
          </button>
        </div>
      </Modal>

      {toast ? (
        <div
          className={cn("toast", toast.kind === "error" && "toast-error")}
          role="status"
          aria-live="polite"
        >
          {toast.kind === "error" ? (
            <CircleAlert size={17} />
          ) : (
            <span className="toast-check">
              <Check size={13} strokeWidth={3} />
            </span>
          )}
          {toast.text}
        </div>
      ) : null}
    </div>
  );
}
