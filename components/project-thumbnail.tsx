"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildPreviewDocument } from "@/lib/preview-bridge";
import type { Project } from "@/lib/types";

const BASE_WIDTH = 1160;
const BASE_HEIGHT = 720;

/**
 * A scaled, inert screenshot-like view of the real generated app. It runs
 * inside the same opaque-origin sandbox as the main preview, so card hover
 * effects and data persistence can be verified simply by looking at it.
 */
export function ProjectThumbnail({ project }: { project: Project }) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(300);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const update = () => {
      const next = host.getBoundingClientRect().width;
      if (next > 0) setWidth(next);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(host);
    return () => observer.disconnect();
  }, []);

  const srcDoc = useMemo(() => {
    if (!project.code) return "";
    try {
      return buildPreviewDocument({
        code: project.code,
        data: project.previewData,
        appId: project.id,
        mode: "preview",
      });
    } catch {
      return "";
    }
  }, [project.code, project.previewData, project.id]);

  if (!srcDoc) return null;
  const scale = width / BASE_WIDTH;

  return (
    <div ref={hostRef} className="project-thumb" aria-hidden="true">
      <iframe
        title={`${project.name} 缩略预览`}
        srcDoc={srcDoc}
        sandbox="allow-scripts allow-forms"
        tabIndex={-1}
        loading="lazy"
        style={{
          width: BASE_WIDTH,
          height: BASE_HEIGHT,
          transform: `scale(${scale})`,
        }}
      />
    </div>
  );
}
