export class GenerationError extends Error {
  code: string;
  retryable: boolean;

  constructor(code: string, message: string, retryable = true) {
    super(message);
    this.name = "GenerationError";
    this.code = code;
    this.retryable = retryable;
  }
}

export function toGenerationError(error: unknown): GenerationError {
  if (error instanceof GenerationError) return error;
  const message = error instanceof Error ? error.message : "生成过程中遇到未知问题";
  return new GenerationError("GENERATION_FAILED", message, true);
}
