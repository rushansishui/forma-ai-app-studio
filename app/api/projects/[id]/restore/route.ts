import { getProject, getProjectDetails, restoreVersion } from "@/lib/db";
import { jsonError } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Context = { params: Promise<{ id: string }> };

export async function POST(request: Request, context: Context) {
  const { id } = await context.params;
  if (!getProject(id)) return jsonError("没有找到这个应用。", 404, "NOT_FOUND");
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError("请求格式不正确。", 400, "INVALID_JSON");
  }
  const versionId = (body as { versionId?: unknown } | null)?.versionId;
  if (typeof versionId !== "string" || !versionId) {
    return jsonError("缺少要恢复的版本。", 400, "MISSING_VERSION");
  }
  const project = restoreVersion(id, versionId);
  if (!project) return jsonError("这个版本不存在或已被清理。", 404, "VERSION_NOT_FOUND");
  return Response.json({ project: getProjectDetails(id) });
}
