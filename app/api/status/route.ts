import { getEngineInfo } from "@/lib/engine-status";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return Response.json({ engine: getEngineInfo() });
}
