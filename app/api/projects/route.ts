import { createProject, listProjects } from "@/lib/db";
import { jsonError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ projects: listProjects() });
}

export async function POST(request: Request) {
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 100_000) {
    return jsonError("请求内容过大。", 413, "PAYLOAD_TOO_LARGE");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("请求格式不正确。", 400, "INVALID_JSON");
  }
  if (!body || typeof body !== "object") {
    return jsonError("请描述你想做的应用。", 400, "MISSING_PROMPT");
  }
  const rawPrompt = (body as { prompt?: unknown }).prompt;
  if (typeof rawPrompt !== "string") {
    return jsonError("请描述你想做的应用。", 400, "MISSING_PROMPT");
  }
  const prompt = rawPrompt.replace(/\r\n/g, "\n").trim();
  if (prompt.length < 4) {
    return jsonError("再多描述一点吧，至少写 4 个字。", 400, "PROMPT_TOO_SHORT");
  }
  if (prompt.length > 2000) {
    return jsonError("描述请控制在 2000 字以内。", 400, "PROMPT_TOO_LONG");
  }
  const project = createProject(prompt);
  return Response.json({ project }, { status: 201 });
}
