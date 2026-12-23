import {
  addMessage,
  getLastUserMessage,
  getProject,
  getProjectDetails,
  persistGeneratedRevision,
  updateProjectStatus,
} from "@/lib/db";
import { GenerationError, toGenerationError } from "@/lib/errors";
import { generateRevision } from "@/lib/generate";
import {
  acquireGeneration,
  releaseGeneration,
} from "@/lib/generation-lock";
import type { ProjectWithDetails, StreamEvent } from "@/lib/types";
import { jsonError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const project = getProject(id);
  if (!project) return jsonError("没有找到这个应用。", 404, "NOT_FOUND");

  let promptArg = "";
  try {
    const text = await request.text();
    if (text.trim()) {
      const body = JSON.parse(text) as { prompt?: unknown };
      if (typeof body.prompt === "string") promptArg = body.prompt.trim();
    }
  } catch {
    return jsonError("请求格式不正确。", 400, "INVALID_JSON");
  }
  if (promptArg.length > 1500) {
    return jsonError("单次修改描述请控制在 1500 字以内。", 400, "PROMPT_TOO_LONG");
  }
  if (promptArg && promptArg.length < 2) {
    return jsonError("再多说一点你想怎么改吧。", 400, "PROMPT_TOO_SHORT");
  }

  if (!acquireGeneration(id)) {
    return jsonError(
      "这个应用正在生成中，请稍等几秒，不要重复提交。",
      409,
      "GENERATION_IN_PROGRESS",
    );
  }

  // Everything below is synchronous up to returning the stream, so no other
  // request can slip between acquiring the lock and inserting the message.
  let runPrompt = promptArg;
  if (promptArg) {
    addMessage(id, "user", promptArg);
  } else {
    const lastUser = getLastUserMessage(id);
    if (lastUser) {
      runPrompt = lastUser.content;
    } else {
      runPrompt = project.prompt;
      addMessage(id, "user", runPrompt);
    }
  }
  const previous: ProjectWithDetails | null = project.code
    ? (getProjectDetails(id) as ProjectWithDetails)
    : null;
  updateProjectStatus(id, "generating");

  const encoder = new TextEncoder();
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      let closed = false;
      const send = (event: StreamEvent) => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
        } catch {
          closed = true;
        }
      };
      try {
        const result = await generateRevision({
          prompt: runPrompt,
          previous,
          onStage: (stage) => {
            send({ type: "stage", ...stage });
          },
        });
        const saved = persistGeneratedRevision(id, {
          name: result.name,
          description: result.description,
          icon: result.icon,
          summary: result.summary,
          features: result.features,
          code: result.code,
          template: result.template,
          engine: result.engine,
          model: result.model,
          config: result.config,
          label: result.label,
        });
        send({ type: "done", project: saved });
      } catch (caught) {
        const error = toGenerationError(caught);
        const isHint = error instanceof GenerationError && !error.retryable;
        addMessage(id, "assistant", error.message, {
          error: error.retryable,
          hint: isHint,
          code: error.code,
        });
        updateProjectStatus(id, previous ? "ready" : "error");
        const latest = getProjectDetails(id);
        if (latest) {
          send({
            type: "error",
            code: error.code,
            message: error.message,
            retryable: error.retryable,
            project: latest,
          });
        }
        console.error(`[forma] generation failed (${error.code}):`, error.message);
      } finally {
        releaseGeneration(id);
        if (!closed) {
          try {
            controller.close();
          } catch {
            // The consumer may already have disconnected.
          }
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      "Content-Type": "application/x-ndjson; charset=utf-8",
      "Cache-Control": "no-cache, no-transform",
      "X-Accel-Buffering": "no",
    },
  });
}
