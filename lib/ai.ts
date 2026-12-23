import { GenerationError } from "./errors";
import type { EngineInfo, GenerationStage, Project } from "./types";
import { extractRequestedName } from "./demo";
import { sanitizeAppName, stripCodeFences, truncate } from "./utils";

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

interface AIConfig {
  apiKey: string;
  baseUrl: string;
  model: string;
  maxTokens: number;
  temperature: number | null;
}

export interface AIRevision {
  name: string;
  description: string;
  icon: string;
  summary: string;
  features: string[];
  code: string;
  label: string;
}

interface Plan {
  name: string;
  description: string;
  icon: string;
  summary: string;
  features: string[];
}

function getConfig(engine: EngineInfo): AIConfig {
  const apiKey = process.env.AI_API_KEY?.trim();
  if (!apiKey) {
    throw new GenerationError(
      "AI_UNAVAILABLE",
      "当前服务没有配置模型密钥，无法进行 AI 生成。请配置 AI_API_KEY，或移除它使用演示引擎。",
      true,
    );
  }
  const baseUrl = process.env.AI_BASE_URL?.trim() || "https://api.openai.com/v1";
  const maxTokensRaw = Number(process.env.AI_MAX_TOKENS || 16000);
  const temperatureRaw = process.env.AI_TEMPERATURE;
  let temperature: number | null = 0.55;
  if (temperatureRaw !== undefined && temperatureRaw !== "") {
    const parsed = Number(temperatureRaw);
    temperature = Number.isFinite(parsed) ? parsed : null;
  }
  return {
    apiKey,
    baseUrl,
    model: engine.model || process.env.AI_MODEL?.trim() || "gpt-4.1-mini",
    maxTokens: Number.isFinite(maxTokensRaw)
      ? Math.min(Math.max(maxTokensRaw, 1024), 32000)
      : 16000,
    temperature,
  };
}

function completionsUrl(baseUrl: string): string {
  const normalized = baseUrl.replace(/\/+$/, "");
  if (normalized.endsWith("/chat/completions")) return normalized;
  return `${normalized}/chat/completions`;
}

function extractContent(payload: unknown): string {
  const data = payload as {
    choices?: Array<{
      message?: { content?: string | Array<{ type?: string; text?: string }> };
      text?: string;
    }>;
  };
  const message = data.choices?.[0]?.message;
  if (typeof message?.content === "string") return message.content;
  if (Array.isArray(message?.content)) {
    return message.content
      .map((part) => (typeof part?.text === "string" ? part.text : ""))
      .join("");
  }
  if (typeof data.choices?.[0]?.text === "string") return data.choices[0].text;
  return "";
}

function explainHttpError(status: number, detail: string): string {
  if (status === 401 || status === 403) {
    return "模型服务鉴权失败。请检查 AI_API_KEY 是否有效、是否有权访问当前模型。";
  }
  if (status === 404) {
    return "模型或接口地址不可用。请检查 AI_BASE_URL 与 AI_MODEL 是否匹配。";
  }
  if (status === 429) {
    return "模型服务当前繁忙或触发了频率限制，请稍等片刻后重试。";
  }
  const cleanDetail = truncate(detail.replace(/<[^>]+>/g, " "), 220);
  return `模型服务返回错误（HTTP ${status}）${cleanDetail ? `：${cleanDetail}` : ""}`;
}

async function requestCompletion(
  config: AIConfig,
  messages: ChatMessage[],
  options: { maxTokens?: number; temperature?: number | null; timeoutMs?: number } = {},
): Promise<string> {
  const controller = new AbortController();
  const timeoutMs = options.timeoutMs ?? 180_000;
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const body: Record<string, unknown> = {
    model: config.model,
    messages,
    max_tokens: options.maxTokens ?? config.maxTokens,
  };
  const temperature =
    options.temperature !== undefined ? options.temperature : config.temperature;
  if (temperature !== null) body.temperature = temperature;

  const send = async () => {
    const response = await fetch(completionsUrl(config.baseUrl), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    const raw = await response.text();
    return { response, raw };
  };

  try {
    let { response, raw } = await send();
    if (response.status === 400) {
      // A few reasoning models reject `temperature` or `max_tokens`. Retry once
      // with the provider's preferred shape instead of failing a whole build.
      const detail = raw;
      if (/"temperature"|temperature.*(unsupported|not supported)/i.test(detail)) {
        delete body.temperature;
        ({ response, raw } = await send());
      }
      if (
        !response.ok &&
        /max_tokens/.test(detail) &&
        /max_completion_tokens/.test(detail)
      ) {
        delete body.max_tokens;
        body.max_completion_tokens = options.maxTokens ?? config.maxTokens;
        ({ response, raw } = await send());
      }
    }
    if (!response.ok) {
      throw new GenerationError(
        "AI_REQUEST_FAILED",
        explainHttpError(response.status, raw),
        true,
      );
    }
    let payload: unknown;
    try {
      payload = JSON.parse(raw);
    } catch {
      throw new GenerationError(
        "AI_RESPONSE_INVALID",
        "模型服务返回了无法解析的响应，请稍后重试。",
        true,
      );
    }
    const content = extractContent(payload).trim();
    if (!content) {
      throw new GenerationError(
        "AI_RESPONSE_EMPTY",
        "模型没有返回内容，可能是响应被截断。请稍后重试，或换一个上下文更长的模型。",
        true,
      );
    }
    return content;
  } catch (error) {
    if (error instanceof GenerationError) throw error;
    if (controller.signal.aborted) {
      throw new GenerationError(
        "AI_TIMEOUT",
        "模型响应超时，请稍后重试，或换用响应更快的模型。",
        true,
      );
    }
    const detail = error instanceof Error ? error.message : "网络请求失败";
    throw new GenerationError(
      "AI_NETWORK_ERROR",
      `无法连接模型服务：${truncate(detail, 160)}`,
      true,
    );
  } finally {
    clearTimeout(timer);
  }
}

function parsePlan(raw: string): Plan | null {
  let text = raw.trim();
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) text = fenced[1];
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    const value = JSON.parse(text.slice(start, end + 1)) as Partial<Plan>;
    const name = sanitizeAppName(String(value.name ?? ""), "");
    if (!name) return null;
    const features = Array.isArray(value.features)
      ? value.features
          .filter((item): item is string => typeof item === "string")
          .map((item) => truncate(item, 26))
          .filter(Boolean)
          .slice(0, 5)
      : [];
    return {
      name,
      description: truncate(String(value.description ?? ""), 90) || "根据你的想法生成的交互应用",
      icon:
        typeof value.icon === "string" && value.icon.trim()
          ? Array.from(value.icon.trim()).slice(0, 2).join("")
          : "✦",
      summary:
        truncate(String(value.summary ?? ""), 220) ||
        "第一版已经生成完毕，可以在右侧直接体验。",
      features: features.length > 0 ? features : ["真实交互", "自动保存", "响应式布局"],
    };
  } catch {
    return null;
  }
}

function fallbackPlan(prompt: string): Plan {
  const requested = extractRequestedName(prompt);
  const firstClause = prompt.split(/[，。,.!?\n]/)[0] || prompt;
  const cleaned = sanitizeAppName(firstClause.replace(/^帮我做(?:一个|一款)|^做一个|^创建|^生成/g, ""), "");
  return {
    name: requested ?? cleaned ?? "灵感小应用",
    description: truncate(prompt, 70),
    icon: "✦",
    summary: "第一版已经生成完毕，可以在右侧直接体验。所有操作都会自动保存。",
    features: ["真实交互", "自动保存", "响应式布局"],
  };
}

const DESIGN_SYSTEM_PROMPT = `You are the product engineer inside Forma, an AI app studio. You build complete, polished, genuinely usable web apps as ONE self-contained HTML document.

Hard requirements for every output:
1. Output ONLY the complete HTML document. No markdown fences, no prose before or after. Start with <!doctype html> and end with </html>. Use Chinese for the UI unless the user clearly requests another language.
2. Everything must be inline: CSS in <style>, JavaScript in <script>, and visuals with inline SVG / CSS / Unicode / safe data URIs. Do not use <script src>, external stylesheets, frameworks, external fonts, or remote dependencies. Do not call fetch, XMLHttpRequest, WebSocket, EventSource, navigator.sendBeacon, dynamic import(), or any network API. The preview runs under a strict Content-Security-Policy.
3. Persist all user-created data and meaningful state with localStorage (single JSON key, e.g. "forma:app:v1"): load with try/catch and defaults; save on every mutation. The platform transparently maps localStorage to durable server storage. Never use window.parent, postMessage, cookies, IndexedDB, or server code. Never navigate away from the page; use in-page state and overlays.
4. Build a real product, not a landing-page mock or feature list. Implement the core workflow end-to-end with meaningful interactions (create / edit / filter / move / complete / book / calculate, as relevant), sensible empty states, visible feedback, and persistence across reloads. No dead buttons, placeholder links, lorem ipsum, TODO, or "demo only" labels.
5. Make it beautiful and intentional: a distinct visual direction that fits the brief, clear typographic hierarchy (system Chinese fonts + optional serif display), thoughtful spacing, strong contrast, restrained color, consistent radii/shadows, and small purposeful motion. Avoid generic purple gradients, default bootstrap look, and emoji overload. It must feel like a real designed product.
6. Responsive from 360px to 1440px with no horizontal overflow, clipped controls, or overlapping content. Use semantic HTML, real <button>/<label>/inputs, visible focus states, keyboard support, and accessible names. Escape any user-entered text before inserting into innerHTML (define and use escapeHtml). Use an inline toast or status region for feedback, never alert/confirm/prompt.
7. Include default realistic content so the first view is compelling and the app can be explored immediately. All dynamic content must be escaped and XSS-safe. Do not include any "AI generated", "demo", "template" or meta commentary inside the app.
8. Return the full document every time, even for small edits. Use plain inline classic scripts (no imports or top-level await).`;

function planMessages(prompt: string): ChatMessage[] {
  return [
    {
      role: "system",
      content:
        "You are a senior product manager planning a small web app. Return strict JSON only, no markdown. The JSON schema is: {\"name\": string (2-20 chars, a concrete app/brand name, not generic), \"description\": string (<=60 Chinese chars), \"icon\": string (one emoji or simple symbol), \"summary\": string (one or two Chinese sentences describing what was built and the key thing to try), \"features\": string[] (3-5 very short Chinese feature names)}. Do not wrap the JSON in code fences.",
    },
    {
      role: "user",
      content: `用户想做：\n${prompt}\n\n请只输出规划 JSON。`,
    },
  ];
}

function validateGeneratedHtml(html: string): string[] {
  const problems: string[] = [];
  if (html.length < 700) problems.push("文档过短，可能没有生成完整应用");
  if (html.length > 150_000) problems.push("文档超过 150 KB，请在保持功能的前提下去掉冗余代码");
  if (!/<!doctype\s+html/i.test(html)) problems.push("缺少 <!doctype html>");
  if (!/<html[\s>]/i.test(html) || !/<\/html>\s*$/i.test(html)) {
    problems.push("缺少完整的 <html>…</html> 结构");
  }
  if (!/<head[\s>]/i.test(html) || !/<body[\s>]/i.test(html)) {
    problems.push("缺少 <head> 或 <body>");
  }
  if (!/<script[\s>]/i.test(html)) problems.push("没有内联 JavaScript，应用不可交互");
  if (!/localStorage\s*\.\s*(getItem|setItem)/.test(html)) {
    problems.push("没有使用 localStorage 持久化数据");
  }
  if (/<script[^>]+\bsrc\s*=/i.test(html)) {
    problems.push("禁止外部脚本，请把所有 JavaScript 内联");
  }
  if (/<link[^>]+rel\s*=\s*["']?stylesheet/i.test(html)) {
    problems.push("禁止外部样式表，请把 CSS 内联");
  }
  if (/@import\s+(?:url\()?["']?https?:/i.test(html)) {
    problems.push("CSS 中禁止远程 @import");
  }
  const forbiddenNetwork: Array<[RegExp, string]> = [
    [/\bfetch\s*\(/, "fetch"],
    [/\bXMLHttpRequest\b/, "XMLHttpRequest"],
    [/\bnew\s+WebSocket\b/, "WebSocket"],
    [/\bEventSource\b/, "EventSource"],
    [/\bsendBeacon\s*\(/, "sendBeacon"],
    [/\bimport\s*\(/, "dynamic import()"],
  ];
  for (const [pattern, label] of forbiddenNetwork) {
    if (pattern.test(html)) problems.push(`禁止网络请求：${label}`);
  }
  const scriptRegex = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;
  const scripts: string[] = [];
  let match: RegExpExecArray | null;
  while ((match = scriptRegex.exec(html)) !== null) {
    const openTag = match[0].slice(0, match[0].indexOf(">") + 1);
    const typeMatch = openTag.match(/\btype\s*=\s*["']?([^"'\s>]+)/i);
    const type = typeMatch?.[1]?.toLowerCase() ?? "";
    if (
      type &&
      type !== "text/javascript" &&
      type !== "application/javascript" &&
      type !== "module"
    ) {
      continue;
    }
    if (match[1].trim()) scripts.push(match[1]);
  }
  if (scripts.length === 0) {
    problems.push("没有可执行的内联脚本");
  }
  scripts.forEach((script, index) => {
    try {
      // Compile only. This never executes generated code on the server.
      // eslint-disable-next-line no-new-func
      new Function(script);
    } catch (error) {
      const message = error instanceof Error ? error.message : "未知语法错误";
      problems.push(`第 ${index + 1} 段内联脚本存在语法错误：${truncate(message, 140)}`);
    }
  });
  if (/\bwindow\.(parent|top)\b/.test(html) || /\bparent\.postMessage\b/.test(html)) {
    problems.push("不要访问 window.parent 或调用 postMessage，存储同步由平台处理");
  }
  return problems;
}

export function validateGeneratedCode(code: string): string[] {
  return validateGeneratedHtml(stripCodeFences(code));
}

async function generateCodeWithRepair(
  config: AIConfig,
  baseMessages: ChatMessage[],
  onStage: (stage: GenerationStage) => void,
): Promise<string> {
  const conversation = [...baseMessages];
  let lastCode = "";
  let lastProblems: string[] = [];

  for (let attempt = 0; attempt < 3; attempt += 1) {
    if (attempt > 0) {
      onStage({
        stage: "repairing",
        detail:
          attempt === 1
            ? "发现需要修正的细节，正在自动修复"
            : "再次检查并修正生成结果",
      });
      conversation.push({ role: "assistant", content: lastCode });
      conversation.push({
        role: "user",
        content: `上面的 HTML 没通过平台的静态检查：\n- ${lastProblems.join("\n- ")}\n\n请修复全部问题后，重新输出完整、可运行的 HTML 文档。只输出文档本身，不要解释，不要使用 markdown 代码围栏。`,
      });
    }
    const raw = await requestCompletion(config, conversation, {
      maxTokens: config.maxTokens,
      temperature: attempt === 0 ? config.temperature : 0.2,
    });
    const code = stripCodeFences(raw);
    lastCode = code;
    onStage({
      stage: "checking",
      detail:
        attempt === 0
          ? "正在校验页面结构、脚本语法与持久化逻辑"
          : "正在复查修正后的完整应用",
    });
    const problems = validateGeneratedHtml(code);
    if (problems.length === 0) return code;
    lastProblems = problems;
    if (attempt === 2) {
      throw new GenerationError(
        "AI_CODE_INVALID",
        `模型生成的应用没有通过校验：${lastProblems.join("；")}。可以重试这次生成。`,
        true,
      );
    }
  }
  throw new GenerationError("AI_CODE_INVALID", "模型生成的应用没有通过校验，请重试。", true);
}

export async function generateAIRevision(options: {
  prompt: string;
  previous: Project | null;
  engine: EngineInfo;
  onStage: (stage: GenerationStage) => void;
}): Promise<AIRevision> {
  const { prompt, previous, engine, onStage } = options;
  const config = getConfig(engine);

  if (previous?.code) {
    onStage({ stage: "understanding", detail: "正在理解这轮修改对现有应用的影响" });
    const baseMessages: ChatMessage[] = [
      { role: "system", content: DESIGN_SYSTEM_PROMPT },
      {
        role: "user",
        content: `现有应用名为「${previous.name}」，最初的需求是：\n${previous.prompt}\n\n请在这个现有 HTML 的基础上按新要求修改。保持原有 localStorage 数据键和数据结构尽量兼容，保留未被要求改动的功能与设计质量。\n\n新要求：\n${prompt}\n\n请输出修改后的完整 HTML 文档。`,
      },
      { role: "assistant", content: previous.code },
      {
        role: "user",
        content: "请应用上面的修改，输出完整的最新 HTML 文档。",
      },
    ];
    onStage({ stage: "building", detail: "正在修改界面、交互与状态逻辑" });
    const code = await generateCodeWithRepair(config, baseMessages, onStage);
    const requestedName = extractRequestedName(prompt);
    const targetName = requestedName
      ? sanitizeAppName(requestedName, previous.name)
      : previous.name;
    return {
      name: targetName,
      description: previous.description,
      icon: previous.icon,
      summary:
        "这一轮修改已经写入应用并保存为新版本。改动已同步到右侧预览，原有数据会在结构兼容时继续保留。",
      features: [
        truncate(prompt, 32),
        "代码已通过静态检查",
        "支持回退到上一版本",
      ],
      code,
      label: "对话修改",
    };
  }

  onStage({ stage: "understanding", detail: "正在理解需求、用户与关键使用场景" });
  let plan: Plan | null = null;
  try {
    const planRaw = await requestCompletion(config, planMessages(prompt), {
      maxTokens: 900,
      temperature: 0.35,
      timeoutMs: 60_000,
    });
    plan = parsePlan(planRaw);
  } catch (error) {
    if (error instanceof GenerationError && error.code === "AI_REQUEST_FAILED") {
      throw error;
    }
    plan = null;
  }
  const effectivePlan = plan ?? fallbackPlan(prompt);
  onStage({
    stage: "planning",
    detail: `已确定「${effectivePlan.name}」的页面结构与数据模型`,
  });
  onStage({ stage: "building", detail: "正在编写界面、视觉与完整交互" });

  const baseMessages: ChatMessage[] = [
    { role: "system", content: DESIGN_SYSTEM_PROMPT },
    {
      role: "user",
      content: `用户需求：\n${prompt}\n\n产品规划（供参考）：\n${JSON.stringify(
        effectivePlan,
        null,
        2,
      )}\n\n请现在构建这个完整应用。直接输出 HTML 文档。`,
    },
  ];
  const code = await generateCodeWithRepair(config, baseMessages, onStage);
  return {
    name: effectivePlan.name,
    description: effectivePlan.description,
    icon: effectivePlan.icon,
    summary: effectivePlan.summary,
    features: effectivePlan.features,
    code,
    label: "首次生成",
  };
}
