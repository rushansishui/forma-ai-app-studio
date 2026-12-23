import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import type {
  EngineKind,
  Message,
  MessageMeta,
  Project,
  ProjectConfig,
  ProjectStatus,
  ProjectWithDetails,
  Version,
} from "./types";

type Db = DatabaseSync;

type ProjectRow = {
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
  published: number;
  preview_data: string;
  config: string;
  created_at: string;
  updated_at: string;
};

type MessageRow = {
  id: string;
  project_id: string;
  role: "user" | "assistant";
  content: string;
  meta: string | null;
  created_at: string;
};

type VersionRow = {
  id: string;
  project_id: string;
  number: number;
  label: string;
  summary: string;
  name: string;
  code: string;
  config: string;
  created_at: string;
};

declare global {
  // eslint-disable-next-line no-var
  var __formaDb: Db | undefined;
}

function parseJson<T>(value: string | null | undefined, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function openDatabase(): Db {
  const dataDir = process.env.DATA_DIR
    ? path.resolve(process.env.DATA_DIR)
    : path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const db = new DatabaseSync(path.join(dataDir, "forma.db"), { timeout: 5000 });
  db.exec("PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;");
  db.exec(`
    CREATE TABLE IF NOT EXISTS projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      prompt TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon TEXT NOT NULL DEFAULT '✦',
      status TEXT NOT NULL DEFAULT 'draft',
      code TEXT,
      template TEXT,
      engine TEXT,
      model TEXT,
      version INTEGER NOT NULL DEFAULT 0,
      slug TEXT UNIQUE,
      published INTEGER NOT NULL DEFAULT 0,
      preview_data TEXT NOT NULL DEFAULT '{}',
      config TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      role TEXT NOT NULL,
      content TEXT NOT NULL,
      meta TEXT,
      created_at TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_messages_project ON messages(project_id);
    CREATE TABLE IF NOT EXISTS versions (
      id TEXT PRIMARY KEY,
      project_id TEXT NOT NULL REFERENCES projects(id) ON DELETE CASCADE,
      number INTEGER NOT NULL,
      label TEXT NOT NULL,
      summary TEXT NOT NULL DEFAULT '',
      name TEXT NOT NULL,
      code TEXT NOT NULL,
      config TEXT NOT NULL DEFAULT '{}',
      created_at TEXT NOT NULL,
      UNIQUE(project_id, number)
    );
    CREATE INDEX IF NOT EXISTS idx_versions_project ON versions(project_id, number DESC);
  `);
  return db;
}

function inTransaction<T>(db: Db, work: () => T): T {
  db.exec("BEGIN IMMEDIATE");
  try {
    const result = work();
    db.exec("COMMIT");
    return result;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {
      // The original error is more useful than a failed rollback.
    }
    throw error;
  }
}

function getDb(): Db {
  if (!globalThis.__formaDb) {
    globalThis.__formaDb = openDatabase();
  }
  return globalThis.__formaDb;
}

function nowIso() {
  return new Date().toISOString();
}

function newId(bytes = 6) {
  return crypto.randomBytes(bytes).toString("hex");
}

function rowToProject(row: ProjectRow): Project {
  const previewData = parseJson<unknown>(row.preview_data, {});
  const safePreview: Record<string, string> = {};
  if (previewData && typeof previewData === "object" && !Array.isArray(previewData)) {
    for (const [key, value] of Object.entries(previewData as Record<string, unknown>)) {
      if (typeof value === "string") safePreview[key] = value;
    }
  }
  return {
    id: row.id,
    name: row.name,
    prompt: row.prompt,
    description: row.description,
    icon: row.icon,
    status: row.status,
    code: row.code,
    template: row.template,
    engine: row.engine,
    model: row.model,
    version: row.version,
    slug: row.slug,
    published: Boolean(row.published),
    previewData: safePreview,
    config: parseJson<ProjectConfig>(row.config, {}),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function rowToMessage(row: MessageRow): Message {
  return {
    id: row.id,
    role: row.role,
    content: row.content,
    meta: parseJson<MessageMeta | null>(row.meta, null),
    createdAt: row.created_at,
  };
}

function rowToVersion(row: VersionRow): Version {
  return {
    id: row.id,
    number: row.number,
    label: row.label,
    summary: row.summary,
    name: row.name,
    code: row.code,
    config: parseJson<ProjectConfig>(row.config, {}),
    createdAt: row.created_at,
  };
}

export function listProjects(): Project[] {
  const rows = getDb()
    .prepare("SELECT * FROM projects ORDER BY updated_at DESC")
    .all() as ProjectRow[];
  return rows.map(rowToProject);
}

export function getProject(id: string): Project | null {
  const row = getDb().prepare("SELECT * FROM projects WHERE id = ?").get(id) as
    | ProjectRow
    | undefined;
  return row ? rowToProject(row) : null;
}

export function getProjectDetails(id: string): ProjectWithDetails | null {
  const project = getProject(id);
  if (!project) return null;
  const messages = (
    getDb()
      .prepare("SELECT * FROM messages WHERE project_id = ? ORDER BY rowid ASC")
      .all(id) as MessageRow[]
  ).map(rowToMessage);
  const versions = (
    getDb()
      .prepare("SELECT * FROM versions WHERE project_id = ? ORDER BY number DESC")
      .all(id) as VersionRow[]
  ).map(rowToVersion);
  return { ...project, messages, versions };
}

export function createProject(prompt: string): ProjectWithDetails {
  const db = getDb();
  const now = nowIso();
  const id = newId();
  db.prepare(
    `INSERT INTO projects (id, name, prompt, status, created_at, updated_at)
     VALUES (?, ?, ?, 'draft', ?, ?)`,
  ).run(id, "未命名应用", prompt, now, now);
  return getProjectDetails(id) as ProjectWithDetails;
}

export function updateProjectStatus(id: string, status: ProjectStatus): void {
  getDb()
    .prepare("UPDATE projects SET status = ?, updated_at = ? WHERE id = ?")
    .run(status, nowIso(), id);
}

export function addMessage(
  projectId: string,
  role: "user" | "assistant",
  content: string,
  meta: MessageMeta | null = null,
): Message {
  const message: Message = {
    id: newId(8),
    role,
    content,
    meta,
    createdAt: nowIso(),
  };
  getDb()
    .prepare(
      "INSERT INTO messages (id, project_id, role, content, meta, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    )
    .run(
      message.id,
      projectId,
      message.role,
      message.content,
      meta ? JSON.stringify(meta) : null,
      message.createdAt,
    );
  return message;
}

export function getLastUserMessage(projectId: string): Message | null {
  const row = getDb()
    .prepare(
      "SELECT * FROM messages WHERE project_id = ? AND role = 'user' ORDER BY rowid DESC LIMIT 1",
    )
    .get(projectId) as MessageRow | undefined;
  return row ? rowToMessage(row) : null;
}

export interface PersistGeneratedInput {
  name: string;
  description: string;
  icon: string;
  summary: string;
  features: string[];
  code: string;
  template: string | null;
  engine: EngineKind;
  model: string | null;
  config: ProjectConfig;
  label: string;
}

/**
 * Stores a successfully generated revision. The code, version snapshot and
 * assistant message are always committed together.
 */
export function persistGeneratedRevision(
  projectId: string,
  input: PersistGeneratedInput,
): ProjectWithDetails {
  const db = getDb();
  inTransaction(db, () => {
    const project = getProject(projectId);
    if (!project) throw new Error("Project not found");
    const now = nowIso();
    const nextVersion = project.version + 1;
    db.prepare(
      `UPDATE projects
       SET name = ?, description = ?, icon = ?, status = 'ready', code = ?, template = ?,
           engine = ?, model = ?, version = ?, config = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      input.name,
      input.description,
      input.icon,
      input.code,
      input.template,
      input.engine,
      input.model,
      nextVersion,
      JSON.stringify(input.config),
      now,
      projectId,
    );
    db.prepare(
      `INSERT INTO versions (id, project_id, number, label, summary, name, code, config, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    ).run(
      newId(8),
      projectId,
      nextVersion,
      input.label,
      input.summary,
      input.name,
      input.code,
      JSON.stringify(input.config),
      now,
    );
    db.prepare(
      `DELETE FROM versions WHERE project_id = ? AND number NOT IN (
         SELECT number FROM versions WHERE project_id = ? ORDER BY number DESC LIMIT 30
       )`,
    ).run(projectId, projectId);
    addMessage(projectId, "assistant", input.summary, { features: input.features });
  });
  return getProjectDetails(projectId) as ProjectWithDetails;
}

export function savePreviewData(
  projectId: string,
  data: Record<string, string>,
): Project | null {
  const result = getDb()
    .prepare("UPDATE projects SET preview_data = ?, updated_at = ? WHERE id = ?")
    .run(JSON.stringify(data), nowIso(), projectId);
  if (Number(result.changes) === 0) return null;
  return getProject(projectId);
}

export function renameProject(projectId: string, name: string): Project | null {
  const result = getDb()
    .prepare("UPDATE projects SET name = ?, updated_at = ? WHERE id = ?")
    .run(name, nowIso(), projectId);
  if (Number(result.changes) === 0) return null;
  return getProject(projectId);
}

function createUniqueSlug(): string {
  const db = getDb();
  for (let attempt = 0; attempt < 8; attempt += 1) {
    const slug = `app-${crypto.randomBytes(5).toString("hex")}`;
    const exists = db.prepare("SELECT 1 FROM projects WHERE slug = ?").get(slug);
    if (!exists) return slug;
  }
  return `app-${crypto.randomUUID()}`;
}

export function setPublished(projectId: string, published: boolean): Project | null {
  const db = getDb();
  const project = getProject(projectId);
  if (!project) return null;
  if (published && !project.code) return null;
  let slug = project.slug;
  if (published && !slug) slug = createUniqueSlug();
  db.prepare(
    "UPDATE projects SET published = ?, slug = ?, updated_at = ? WHERE id = ?",
  ).run(published ? 1 : 0, slug, nowIso(), projectId);
  return getProject(projectId);
}

export function getPublishedProject(slug: string): Project | null {
  const row = getDb()
    .prepare("SELECT * FROM projects WHERE slug = ? AND published = 1")
    .get(slug) as ProjectRow | undefined;
  return row ? rowToProject(row) : null;
}

export function restoreVersion(
  projectId: string,
  versionId: string,
): ProjectWithDetails | null {
  const db = getDb();
  const changed = inTransaction(db, () => {
    const project = getProject(projectId);
    if (!project) return false;
    const target = db
      .prepare("SELECT * FROM versions WHERE id = ? AND project_id = ?")
      .get(versionId, projectId) as VersionRow | undefined;
    if (!target) return false;
    const now = nowIso();
    const nextVersion = project.version + 1;
    db.prepare(
      `UPDATE projects
       SET code = ?, config = ?, template = ?, name = ?, status = 'ready', version = ?, updated_at = ?
       WHERE id = ?`,
    ).run(
      target.code,
      target.config,
      parseJson<ProjectConfig>(target.config, {}).template ?? null,
      target.name,
      nextVersion,
      now,
      projectId,
    );
    db.prepare(
      `INSERT INTO versions (id, project_id, number, label, summary, name, code, config, created_at)
       VALUES (?, ?, ?, '版本恢复', ?, ?, ?, ?, ?)`,
    ).run(
      newId(8),
      projectId,
      nextVersion,
      `恢复到 v${target.number}`,
      target.name,
      target.code,
      target.config,
      now,
    );
    addMessage(projectId, "assistant", `已恢复到 v${target.number}，并保存为最新的 v${nextVersion}。`, {
      features: ["代码与主题配置已回退", "应用数据保持不变"],
    });
    return true;
  });
  return changed ? getProjectDetails(projectId) : null;
}

export function deleteProject(projectId: string): boolean {
  const result = getDb().prepare("DELETE FROM projects WHERE id = ?").run(projectId);
  return Number(result.changes) > 0;
}

export function getProjectCount(): number {
  const row = getDb().prepare("SELECT COUNT(*) AS count FROM projects").get() as
    | { count: number | bigint }
    | undefined;
  return Number(row?.count ?? 0);
}
