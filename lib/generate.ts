import { generateAIRevision } from "./ai";
import { generateDemoRevision } from "./demo";
import { getEngineInfo } from "./engine-status";
import type { GenerationResult, GenerationStage, Project } from "./types";

export async function generateRevision(options: {
  prompt: string;
  previous: Project | null;
  onStage: (stage: GenerationStage) => void;
}): Promise<GenerationResult> {
  const { prompt, previous, onStage } = options;
  const engine = getEngineInfo();

  if (engine.mode === "ai") {
    const result = await generateAIRevision({
      prompt,
      previous,
      engine,
      onStage,
    });
    return {
      ...result,
      template: previous?.template ?? null,
      engine: "ai",
      model: engine.model,
      config: previous?.config ?? {},
    };
  }

  const result = await generateDemoRevision({ prompt, previous, onStage });
  return {
    ...result,
    engine: "demo",
    model: null,
  };
}
