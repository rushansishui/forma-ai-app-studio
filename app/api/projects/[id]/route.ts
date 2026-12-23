import {
  deleteProject,
  getProjectDetails,
  renameProject,
} from "@/lib/db";
import { sanitizeAppName } from "@/lib/utils";
import { jsonError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function GET(_request: Request, context: Context) {
  const { id } = await context.params;
  const project = getProjectDetails(id);
  if (!project) return jsonError("没有找到这个应用。", 404, "NOT_FOUND");
  return Response.json({ project });
}

export async function PATCH(request: Request, context: Context) {
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("请求格式不正确。", 400, "INVALID_JSON");
  }
  const rawName = (body as { name?: unknown } | null)?.name;
  if (typeof rawName !== "string") {
    return jsonError("请填写应用名称。", 400, "INVALID_NAME");
  }
  const name = sanitizeAppName(rawName, "");
  if (name.length < 2) {
    return jsonError("应用名称需要 2–22 个字符，可使用文字、数字与空格。", 400, "INVALID_NAME");
  }
  const updated = renameProject(id, name);
  if (!updated) return jsonError("没有找到这个应用。", 404, "NOT_FOUND");
  return Response.json({ project: getProjectDetails(id) });
}

export async function DELETE(_request: Request, context: Context) {
  const { id } = await context.params;
  const deleted = deleteProject(id);
  if (!deleted) return jsonError("没有找到这个应用。", 404, "NOT_FOUND");
  return Response.json({ ok: true });
}
