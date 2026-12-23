import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PublicApp } from "@/components/public-app";
import { getPublishedProject } from "@/lib/db";

export const dynamic = "force-dynamic";

type PageProps = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { slug } = await params;
  const project = getPublishedProject(slug);
  if (!project) return { title: "应用不存在" };
  return {
    title: project.name,
    description: project.description || "由 Forma 构建的可交互应用。",
  };
}

export default async function PublicAppPage({ params }: PageProps) {
  const { slug } = await params;
  const project = getPublishedProject(slug);
  if (!project || !project.code) notFound();
  return (
    <PublicApp
      slug={slug}
      project={{
        id: project.id,
        name: project.name,
        code: project.code,
        previewData: project.previewData,
      }}
    />
  );
}
