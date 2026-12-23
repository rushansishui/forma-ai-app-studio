"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { buildPreviewDocument } from "@/lib/preview-bridge";

interface PublicAppProps {
  slug: string;
  project: {
    id: string;
    name: string;
    code: string;
    previewData: Record<string, string>;
  };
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

/**
 * Published apps are still rendered in an opaque-origin sandbox. The wrapper
 * only relays localStorage snapshots to the public save endpoint, so generated
 * code never runs with Forma's origin or can call Forma's project APIs.
 */
export function PublicApp({ slug, project }: PublicAppProps) {
  const [srcDoc] = useState(() =>
    buildPreviewDocument({
      code: project.code,
      data: project.previewData,
      appId: project.id,
      mode: "preview",
    }),
  );
  const [saveState, setSaveState] = useState<"idle" | "saving" | "saved" | "error">(
    "idle",
  );
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const pendingRef = useRef<Record<string, string> | null>(null);
  const timerRef = useRef<number | null>(null);
  const savingRef = useRef(false);
  const mountedRef = useRef(true);
  const flushRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    document.title = project.name;
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, [project.name]);

  const flush = useCallback(async () => {
    if (savingRef.current) return;
    const data = pendingRef.current;
    if (!data) return;
    pendingRef.current = null;
    savingRef.current = true;
    if (mountedRef.current) setSaveState("saving");
    try {
      const response = await fetch(`/api/public/${encodeURIComponent(slug)}/data`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ data }),
      });
      if (!response.ok) throw new Error("save failed");
      if (mountedRef.current) setSaveState("saved");
    } catch {
      if (!pendingRef.current) pendingRef.current = data;
      if (mountedRef.current) setSaveState("error");
    } finally {
      savingRef.current = false;
      if (pendingRef.current) {
        if (timerRef.current) window.clearTimeout(timerRef.current);
        timerRef.current = window.setTimeout(() => {
          timerRef.current = null;
          void flushRef.current();
        }, 500);
      }
    }
  }, [slug]);

  useEffect(() => {
    flushRef.current = flush;
  }, [flush]);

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
        payload.type !== "storage" ||
        payload.storage !== "localStorage" ||
        payload.appId !== project.id
      ) {
        return;
      }
      const clean = cleanIncomingData(payload.data);
      if (!clean) return;
      pendingRef.current = clean;
      if (timerRef.current) window.clearTimeout(timerRef.current);
      timerRef.current = window.setTimeout(() => {
        timerRef.current = null;
        void flushRef.current();
      }, 380);
    };
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [project.id]);

  // Best-effort flush when the visitor closes or reloads the page.
  useEffect(() => {
    const flushOnExit = () => {
      const data = pendingRef.current;
      if (!data) return;
      try {
        void fetch(`/api/public/${encodeURIComponent(slug)}/data`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data }),
          keepalive: true,
        }).catch(() => {});
      } catch {
        // Nothing else to do while the page is unloading.
      }
    };
    window.addEventListener("pagehide", flushOnExit);
    return () => {
      window.removeEventListener("pagehide", flushOnExit);
      if (timerRef.current) window.clearTimeout(timerRef.current);
      flushOnExit();
    };
  }, [slug]);

  return (
    <div className="public-app">
      <iframe
        ref={iframeRef}
        title={project.name}
        srcDoc={srcDoc}
        sandbox="allow-scripts allow-forms allow-modals allow-popups allow-downloads"
        className="public-frame"
      />
      <div className="sr-only" role="status" aria-live="polite">
        {saveState === "saving"
          ? "正在保存应用数据"
          : saveState === "error"
            ? "保存失败，将自动重试"
            : saveState === "saved"
              ? "应用数据已保存"
              : ""}
      </div>
      {saveState === "error" ? (
        <div className="public-save-error" role="alert">
          <span>数据暂时没有保存成功</span>
          <button
            type="button"
            onClick={() => {
              setSaveState("saving");
              void flushRef.current();
            }}
          >
            重试
          </button>
        </div>
      ) : null}
    </div>
  );
}
