import { getPublishedProject, savePreviewData } from "@/lib/db";
import { jsonError, validatePreviewData } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ slug: string }> };

export async function GET(_request: Request, context: Context) {
  const { slug } = await context.params;
  const project = getPublishedProject(slug);
  if (!project) return jsonError("这个公开应用不存在或已取消发布。", 404, "NOT_FOUND");
  return Response.json({ data: project.previewData });
}

export async function PUT(request: Request, context: Context) {
  const { slug } = await context.params;
  const project = getPublishedProject(slug);
  if (!project) return jsonError("这个公开应用不存在或已取消发布。", 404, "NOT_FOUND");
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
  const updated = savePreviewData(project.id, checked.data);
  if (!updated) return jsonError("保存失败，请稍后重试。", 500, "SAVE_FAILED");
  return Response.json({ ok: true, updatedAt: updated.updatedAt });
}
