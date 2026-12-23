import { HomeView } from "@/components/home-view";
import { listProjects } from "@/lib/db";
import { getEngineInfo } from "@/lib/engine-status";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const projects = listProjects();
  const engine = getEngineInfo();
  return <HomeView initialProjects={projects} engine={engine} />;
}
