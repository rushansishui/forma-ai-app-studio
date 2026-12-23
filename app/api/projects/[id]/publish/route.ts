import { getProject, setPublished } from "@/lib/db";
import { jsonError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  const existing = getProject(id);
  if (!existing) return jsonError("没有找到这个应用。", 404, "NOT_FOUND");
  let published = true;
  const text = await request.text();
  if (text.trim()) {
    try {
      const body = JSON.parse(text) as { published?: unknown };
      if (typeof body.published === "boolean") published = body.published;
    } catch {
      return jsonError("请求格式不正确。", 400, "INVALID_JSON");
    }
  }
  if (published && !existing.code) {
    return jsonError("应用还没有生成完成，暂时不能发布。", 409, "APP_NOT_READY");
  }
  const updated = setPublished(id, published);
  if (!updated) return jsonError("发布状态更新失败，请稍后重试。", 500, "PUBLISH_FAILED");
  return Response.json({
    project: updated,
    publicPath: updated.published && updated.slug ? `/p/${updated.slug}` : null,
  });
}
