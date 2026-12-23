import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Builder } from "@/components/builder";
import { getProjectDetails } from "@/lib/db";
import { getEngineInfo } from "@/lib/engine-status";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { id } = await params;
  const project = getProjectDetails(id);
  return {
    title: project ? `${project.name} · 工作台` : "应用工作台",
  };
}

export default async function BuilderPage({ params }: PageProps) {
  const { id } = await params;
  const project = getProjectDetails(id);
  if (!project) notFound();
  const engine = getEngineInfo();
  return <Builder initialProject={project} engine={engine} />;
}
