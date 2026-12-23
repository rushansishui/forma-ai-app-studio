export type EngineKind = "ai" | "demo";
export type ProjectStatus = "draft" | "generating" | "ready" | "error";

export interface ProjectConfig {
  template?: string;
  palette?: string;
}

export interface Project {
  id: string;
  name: string;
  prompt: string;
  description: string;
  icon: string;
  status: ProjectStatus;
  code: string | null;
  template: string | null;
  engine: EngineKind | null;
  model: string | null;
  version: number;
  slug: string | null;
  published: boolean;
  /** A map of localStorage key → string value, persisted on the server. */
  previewData: Record<string, string>;
  config: ProjectConfig;
  createdAt: string;
  updatedAt: string;
}

export interface MessageMeta {
  features?: string[];
  error?: boolean;
  hint?: boolean;
  code?: string;
}

export interface Message {
  id: string;
  role: "user" | "assistant";
  content: string;
  meta: MessageMeta | null;
  createdAt: string;
}

export interface Version {
  id: string;
  number: number;
  label: string;
  summary: string;
  name: string;
  code: string;
  config: ProjectConfig;
  createdAt: string;
}

export interface ProjectWithDetails extends Project {
  messages: Message[];
  versions: Version[];
}

export interface EngineInfo {
  mode: EngineKind;
  model: string;
  label: string;
  hint: string;
}

export interface GenerationStage {
  stage: "understanding" | "planning" | "building" | "checking" | "repairing";
  detail: string;
}

export interface GenerationResult {
  name: string;
  description: string;
  summary: string;
  features: string[];
  icon: string;
  code: string;
  template: string | null;
  engine: EngineKind;
  model: string | null;
  config: ProjectConfig;
  label: string;
}

export type StreamEvent =
  | { type: "stage"; stage: string; detail: string }
  | { type: "done"; project: ProjectWithDetails }
  | {
      type: "error";
      code: string;
      message: string;
      retryable: boolean;
      project: ProjectWithDetails;
    };
