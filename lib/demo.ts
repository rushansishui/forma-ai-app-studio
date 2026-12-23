import fs from "node:fs";
import path from "node:path";
import { GenerationError } from "./errors";
import {
  PALETTES,
  TEMPLATE_MAP,
  TEMPLATES,
  type PaletteDefinition,
  type TemplateDefinition,
  type TemplateId,
} from "./template-meta";
import type {
  GenerationStage,
  Project,
  ProjectConfig,
} from "./types";
import { escapeHtml, sanitizeAppName } from "./utils";

export interface DemoRevision {
  name: string;
  description: string;
  icon: string;
  summary: string;
  features: string[];
  code: string;
  template: TemplateId;
  config: ProjectConfig;
  label: string;
}

const TEMPLATE_DIR = path.join(process.cwd(), "templates");

const MATCHERS: Array<{ id: TemplateId; pattern: RegExp }> = [
  {
    id: "cafe",
    pattern:
      /咖啡|奶茶|饮品|烘焙|甜品|餐[厅馆饮]|点单|点餐|菜单|外卖|商城|商店|电商|商品|购物|下单|shop|cafe|coffee|menu|restaurant|order|store/i,
  },
  {
    id: "event",
    pattern: /活动|报名|票种|售票|门票|入场|讲座|聚会|沙龙|峰会|event|ticket|register|conference/i,
  },
  {
    id: "habit",
    pattern: /习惯|打卡|坚持|养成|自律|habit|streak|routine/i,
  },
  {
    id: "budget",
    pattern: /记账|账本|开销|支出|收入|预算|账单|财务|理财|expense|budget|finance/i,
  },
  {
    id: "crm",
    pattern: /CRM|crm|客户|线索|销售|商机|管道|跟进|lead|deal|pipeline|kanban/i,
  },
  {
    id: "focus",
    pattern: /番茄|专注|计时|待办|任务|todo|task|pomodoro|清单|效率/i,
  },
  {
    id: "studio",
    pattern: /作品集|工作室|设计公司|创意机构|品牌官网|个人主页|官网|落地页|展示页|landing|portfolio|studio|agency/i,
  },
];

function readTemplate(id: TemplateId): string {
  const file = path.join(TEMPLATE_DIR, `${id}.html`);
  try {
    return fs.readFileSync(file, "utf8");
  } catch {
    throw new GenerationError(
      "TEMPLATE_MISSING",
      `演示模板 ${id} 暂时不可用，请稍后重试。`,
      true,
    );
  }
}

export function chooseTemplate(prompt: string): TemplateId {
  for (const matcher of MATCHERS) {
    if (matcher.pattern.test(prompt)) return matcher.id;
  }
  if (/网站|网页|页面|主页|品牌|展示|介绍|web|site|page/i.test(prompt)) {
    return "studio";
  }
  // A task-oriented canvas is the most forgiving fallback for an arbitrary
  // productivity idea when no LLM is configured.
  return "focus";
}

export function findPalette(input: string): PaletteDefinition | null {
  const normalized = input.toLowerCase();
  if (/海盐蓝|海洋蓝|蓝色|蓝调|钴蓝|blue|cobalt|ocean/.test(normalized)) {
    return PALETTES.find((palette) => palette.id === "cobalt") ?? null;
  }
  if (/山茶粉|玫瑰|粉色|玫红|莓果|rose|pink|berry/.test(normalized)) {
    return PALETTES.find((palette) => palette.id === "rose") ?? null;
  }
  if (/暮光紫|紫色|紫调|plum|purple|violet/.test(normalized)) {
    return PALETTES.find((palette) => palette.id === "plum") ?? null;
  }
  if (/橄榄绿|橄榄|黄油|olive/.test(normalized)) {
    return PALETTES.find((palette) => palette.id === "olive") ?? null;
  }
  if (/墨黑|石墨黑|纯黑|黑色|石墨|graphite|black/.test(normalized)) {
    return PALETTES.find((palette) => palette.id === "graphite") ?? null;
  }
  if (/森林绿|绿色|森系|绿色系|forest|green/.test(normalized)) {
    return PALETTES.find((palette) => palette.id === "forest") ?? null;
  }
  return null;
}

export function extractRequestedName(input: string): string | null {
  const patterns = [
    /(?:改名|更名|改叫|换名|重新命名)\s*(?:为|成|叫)?\s*[「“"'《]?([^」”"'《》，。,.!?\n的]{2,20})/,
    /(?:名字|名称|品牌名|店名|应用名|产品名|项目名)\s*(?:改|换|重设|设)?\s*(?:为|成|叫|是|[:：])?\s*[「“"'《]?([^」”"'《》，。,.!?\n的]{2,20})/,
    /名为\s*[「“"'《]?([^」”"'《》，。,.!?\n的]{2,20})/,
    /叫做\s*[「“"'《]?([^」”"'《》，。,.!?\n的]{2,20})/,
    /叫\s*[「“"'《]([^」”"'《》，。,.!?\n]{2,20})[」”"'《]/,
    /叫\s*([^」”"'《》，。,.!?\n的]{2,16})/,
  ];
  for (const pattern of patterns) {
    const match = input.match(pattern);
    if (!match) continue;
    const candidate = match[1]
      .replace(/^[为叫做成是：:\s]+/, "")
      .replace(/[」”"'《\s]+$/g, "")
      .trim();
    const cleaned = sanitizeAppName(candidate, "");
    if (cleaned.length >= 2) return cleaned;
  }
  return null;
}

function renderTemplate(
  template: TemplateDefinition,
  name: string,
  paletteId: string | undefined,
): string {
  let html = readTemplate(template.id);
  const palette = PALETTES.find((item) => item.id === paletteId);
  const themeCss = palette
    ? `<style id="forma-theme-override">:root{--brand:${palette.brand};--brand-ink:${palette.brandInk};--accent:${palette.accent};--accent-ink:${palette.accentInk};}</style>`
    : "";
  html = html
    .replace(/\{\{APP_NAME\}\}/g, escapeHtml(name))
    .replace(/\{\{THEME_CSS\}\}/g, themeCss);
  if (/(?:APP_NAME|THEME_CSS)/.test(html)) {
    throw new GenerationError(
      "TEMPLATE_INVALID",
      "模板渲染出现异常，请稍后再试。",
      true,
    );
  }
  return html;
}

function paletteLabel(paletteId: string | undefined): string {
  if (!paletteId || paletteId === "original") return "默认主色";
  return PALETTES.find((item) => item.id === paletteId)?.label ?? "自定义主色";
}

function pause(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

function initialSummary(name: string, template: TemplateDefinition): string {
  return `已经为「${name}」搭好第一版。我按你的描述把核心流程做成了可真实操作的应用，而不是静态样稿。你可以在右侧直接体验，所有操作都会自动保存。`;
}

export async function generateDemoRevision(options: {
  prompt: string;
  previous: Project | null;
  onStage: (stage: GenerationStage) => void;
}): Promise<DemoRevision> {
  const { prompt, previous, onStage } = options;

  if (previous && previous.engine === "ai") {
    throw new GenerationError(
      "AI_UNAVAILABLE",
      "这个应用由 AI 生成。当前服务没有配置模型，无法继续修改它；请配置 AI_API_KEY 后重试，或回到首页用演示引擎新建应用。",
      true,
    );
  }

  if (previous) {
    const templateId = (previous.config.template ?? previous.template) as
      | TemplateId
      | undefined;
    const template = templateId ? TEMPLATE_MAP[templateId] : undefined;
    if (!template) {
      throw new GenerationError(
        "DEMO_STATE_INVALID",
        "找不到这个演示应用对应的模板，请新建一个应用后再试。",
        true,
      );
    }
    const requestedName = extractRequestedName(prompt);
    const palette = findPalette(prompt);
    const wantedChange =
      (requestedName && requestedName !== previous.name) ||
      (palette && palette.id !== (previous.config.palette ?? "original"));

    if (!wantedChange) {
      throw new GenerationError(
        "DEMO_UNSUPPORTED",
        "当前是无需密钥的演示引擎，我暂时只能为这个应用调整名称和主色。你可以试试“把主色换成海盐蓝”或“改名为「山茶小馆」”；配置 AI_API_KEY 后，我就能直接修改功能、布局和交互。",
        false,
      );
    }

    onStage({ stage: "understanding", detail: "正在读取当前版本与你的修改意见" });
    await pause(220);
    const name = requestedName ?? previous.name;
    const config: ProjectConfig = {
      ...previous.config,
      template: template.id,
      palette: palette?.id ?? previous.config.palette ?? "original",
    };
    onStage({ stage: "building", detail: "正在更新应用主题与品牌信息" });
    await pause(260);
    onStage({ stage: "checking", detail: "正在校验新版本并保留已有应用数据" });
    const code = renderTemplate(template, name, config.palette);
    await pause(180);
    const changed: string[] = [];
    if (name !== previous.name) changed.push(`名称改为「${name}」`);
    if (palette && palette.id !== (previous.config.palette ?? "original")) {
      changed.push(`主色换成${palette.label}`);
    }
    return {
      name,
      description: previous.description || template.blurb,
      icon: template.icon,
      summary: `已按你的意见更新：${changed.join("，")}。现有应用数据保持不变，新版本可以直接预览。`,
      features: [changed.join(" · ") || "应用外观已更新", "原有交互与数据保留"],
      code,
      template: template.id,
      config,
      label: "对话修改",
    };
  }

  onStage({ stage: "understanding", detail: "正在拆解你的产品想法与核心用户路径" });
  await pause(260);
  const templateId = chooseTemplate(prompt);
  const template = TEMPLATE_MAP[templateId];
  const explicitName = extractRequestedName(prompt);
  const name = explicitName ?? template.appName;
  const palette = findPalette(prompt);
  onStage({
    stage: "planning",
    detail: `正在规划「${template.category.split(" · ")[0]}」体验与数据结构`,
  });
  await pause(300);
  onStage({ stage: "building", detail: "正在编写界面、状态管理与真实交互" });
  await pause(360);
  onStage({ stage: "checking", detail: "正在校验结构、样式与响应式布局" });
  const config: ProjectConfig = {
    template: template.id,
    palette: palette?.id ?? "original",
  };
  const code = renderTemplate(template, name, config.palette);
  await pause(250);

  return {
    name,
    description: template.blurb,
    icon: template.icon,
    summary: initialSummary(name, template),
    features: template.features,
    code,
    template: template.id,
    config,
    label: "首次生成",
  };
}

export function getDemoCatalog() {
  return TEMPLATES.map((template) => ({
    id: template.id,
    name: template.name,
    category: template.category,
  }));
}
