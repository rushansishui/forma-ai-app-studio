declare global {
  // eslint-disable-next-line no-var
  var __formaGenerating: Set<string> | undefined;
}

function locks(): Set<string> {
  if (!globalThis.__formaGenerating) globalThis.__formaGenerating = new Set();
  return globalThis.__formaGenerating;
}

export function acquireGeneration(projectId: string): boolean {
  if (locks().has(projectId)) return false;
  locks().add(projectId);
  return true;
}

export function releaseGeneration(projectId: string): void {
  locks().delete(projectId);
}

export function isGenerating(projectId: string): boolean {
  return locks().has(projectId);
}
