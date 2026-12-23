const MAX_DATA_BYTES = 512 * 1024;
const MAX_KEYS = 120;
const MAX_VALUE_LENGTH = 150 * 1024;

export type PreviewDataResult =
  | { ok: true; data: Record<string, string> }
  | { ok: false; message: string };

/**
 * Preview data is an opaque key→string map from localStorage. Keep it
 * bounded and strictly string-valued so a generated app cannot store
 * unbounded blobs or unexpected structures in our database.
 */
export function validatePreviewData(input: unknown): PreviewDataResult {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { ok: false, message: "应用数据必须是一个键值对象。" };
  }
  const entries = Object.entries(input as Record<string, unknown>);
  if (entries.length > MAX_KEYS) {
    return { ok: false, message: "应用保存的键数量超出限制。" };
  }
  const clean: Record<string, string> = {};
  let total = 0;
  for (const [key, value] of entries) {
    if (typeof value !== "string") {
      return { ok: false, message: "应用数据里的值必须是字符串。" };
    }
    if (key.length > 240 || value.length > MAX_VALUE_LENGTH) {
      return { ok: false, message: "单条应用数据超出大小限制。" };
    }
    total += key.length + value.length;
    if (total > MAX_DATA_BYTES) {
      return { ok: false, message: "应用数据总量超出 512 KB 限制。" };
    }
    clean[key] = value;
  }
  return { ok: true, data: clean };
}

export function jsonError(
  message: string,
  status: number,
  code = "BAD_REQUEST",
): Response {
  return Response.json({ error: { code, message } }, { status });
}
