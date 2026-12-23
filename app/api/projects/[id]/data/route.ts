import { getProject, savePreviewData } from "@/lib/db";
import { jsonError, validatePreviewData } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function PUT(request: Request, context: Context) {
  const { id } = await context.params;
  const project = getProject(id);
  if (!project) {
    console.warn(`[forma] PUT /data could not find project ${id}`);
    return jsonError("没有找到这个应用。", 404, "NOT_FOUND");
  }
  if (!project.code) {
    return jsonError("应用还没有生成内容。", 409, "APP_NOT_READY");
  }
  const contentLength = Number(request.headers.get("content-length") ?? 0);
  if (contentLength > 1024 * 1024) {
    return jsonError("应用数据过大。", 413, "PAYLOAD_TOO_LARGE");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("数据格式不正确。", 400, "INVALID_JSON");
  }
  const checked = validatePreviewData((body as { data?: unknown } | null)?.data);
  if (!checked.ok) return jsonError(checked.message, 400, "INVALID_DATA");
  const updated = savePreviewData(id, checked.data);
  if (!updated) return jsonError("没有找到这个应用。", 404, "NOT_FOUND");
  return Response.json({ ok: true, updatedAt: updated.updatedAt });
}
