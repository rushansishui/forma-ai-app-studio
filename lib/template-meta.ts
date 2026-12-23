export type TemplateId =
  | "cafe"
  | "focus"
  | "crm"
  | "habit"
  | "event"
  | "studio"
  | "budget";

export interface TemplateDefinition {
  id: TemplateId;
  name: string;
  category: string;
  headline: string;
  blurb: string;
  prompt: string;
  icon: string;
  features: string[];
  /** Background colors used by the editorial collage on the home page. */
  swatches: [string, string, string];
  /** Default brand name substituted into {{APP_NAME}}. */
  appName: string;
}

export const TEMPLATES: TemplateDefinition[] = [
  {
    id: "cafe",
    name: "拾光咖啡",
    category: "点单 · 零售",
    headline: "慢一点，喝杯好的。",
    blurb: "有温度的咖啡馆点单页，从选豆到取餐码，一条完整消费链路。",
    prompt:
      "做一个有温度的精品咖啡馆在线点单页：展示咖啡和烘焙菜单，可以加入购物袋、调整数量、填写备注并下单，下单后生成取餐码。",
    icon: "☕",
    features: ["分类菜单", "购物袋与下单", "取餐码与订单状态", "数据自动保存"],
    swatches: ["#543323", "#f2e7d5", "#e87c4b"],
    appName: "拾光咖啡",
  },
  {
    id: "focus",
    name: "一隅专注",
    category: "效率 · 个人",
    headline: "把注意力，还给一件事。",
    blurb: "带任务上下文的番茄钟，把每一次专注变成看得见的积累。",
    prompt:
      "做一个极简专注计时器：番茄钟倒计时、今日任务清单、当前任务选择，以及最近七天的专注统计。",
    icon: "◷",
    features: ["可续跑的番茄钟", "任务清单", "七日专注统计", "数据自动保存"],
    swatches: ["#1f3d33", "#f1eadb", "#f2a465"],
    appName: "一隅专注",
  },
  {
    id: "crm",
    name: "向北客户簿",
    category: "销售 · 协作",
    headline: "让每一条线索，都有下一步。",
    blurb: "小而顺手的销售管道，专注在金额、阶段和下一次跟进。",
    prompt:
      "做一个轻量 CRM 客户线索管理工具：用看板按阶段管理客户，能新增、编辑和推进线索，并展示管道金额和成交统计。",
    icon: "↗",
    features: ["四阶段销售看板", "新增与编辑线索", "一键推进阶段", "管道金额统计"],
    swatches: ["#dbe7ff", "#1b2b58", "#80a6ff"],
    appName: "向北客户簿",
  },
  {
    id: "habit",
    name: "栖木习惯",
    category: "生活 · 成长",
    headline: "每天一点点，长成自己的森林。",
    blurb: "用最近七天的小圆点记录习惯，不制造焦虑，只留下节奏。",
    prompt:
      "做一个习惯打卡应用：可以添加和删除习惯，查看最近七天的打卡记录、连续天数和今日完成进度。",
    icon: "❋",
    features: ["七日打卡格", "连续天数计算", "新增与删除习惯", "今日进度概览"],
    swatches: ["#e4ebd3", "#344d37", "#f2b469"],
    appName: "栖木习惯",
  },
  {
    id: "event",
    name: "在场灵感夜",
    category: "活动 · 报名",
    headline: "把灵感，带到现场。",
    blurb: "为一场城市创意活动做报名页，选票、填写信息，立刻拿到电子入场票。",
    prompt:
      "做一个城市创意活动的报名落地页：展示活动亮点和日程，选择票种并填写信息，报名成功后生成电子票。",
    icon: "✺",
    features: ["三档票种选择", "带校验的报名表", "电子票生成", "报名人数实时更新"],
    swatches: ["#15130f", "#f6d758", "#ff6542"],
    appName: "在场灵感夜",
  },
  {
    id: "studio",
    name: "未迟工作室",
    category: "品牌 · 官网",
    headline: "好想法，不该迟到。",
    blurb: "有编辑感的创意工作室官网，让作品与观点先开口，再留下联系。",
    prompt:
      "做一个有设计感的创意工作室官网：包含品牌主张、作品案例、服务介绍和项目咨询表单。",
    icon: "◒",
    features: ["作品案例弹层", "服务与流程", "项目咨询表单", "真实滚动导航"],
    swatches: ["#f1ede2", "#141512", "#d3ef67"],
    appName: "未迟工作室",
  },
  {
    id: "budget",
    name: "小满账本",
    category: "财务 · 生活",
    headline: "每一笔，都心中有数。",
    blurb: "轻盈的月度记账本，看清钱去了哪里，也给预算留一点余地。",
    prompt:
      "做一个个人月度记账应用：记录支出和收入，按类型与分类筛选流水，查看本月结余、预算进度和分类占比。",
    icon: "◑",
    features: ["收支流水记录", "分类筛选", "预算进度", "分类占比图"],
    swatches: ["#f0e8da", "#3b342b", "#f4a55d"],
    appName: "小满账本",
  },
];

export const TEMPLATE_MAP: Record<TemplateId, TemplateDefinition> = Object.fromEntries(
  TEMPLATES.map((template) => [template.id, template]),
) as Record<TemplateId, TemplateDefinition>;

export interface PaletteDefinition {
  id: string;
  label: string;
  brand: string;
  brandInk: string;
  accent: string;
  accentInk: string;
}

export const PALETTES: PaletteDefinition[] = [
  {
    id: "forest",
    label: "森林绿",
    brand: "#214e3c",
    brandInk: "#fbf7ea",
    accent: "#ef7b4f",
    accentInk: "#2a160e",
  },
  {
    id: "cobalt",
    label: "海盐蓝",
    brand: "#254cc8",
    brandInk: "#ffffff",
    accent: "#f6cd54",
    accentInk: "#1d1a10",
  },
  {
    id: "rose",
    label: "山茶粉",
    brand: "#a23b59",
    brandInk: "#fff8f1",
    accent: "#f3b35c",
    accentInk: "#28170f",
  },
  {
    id: "olive",
    label: "橄榄绿",
    brand: "#4d5b2b",
    brandInk: "#fbf8e8",
    accent: "#e9944a",
    accentInk: "#25180a",
  },
  {
    id: "plum",
    label: "暮光紫",
    brand: "#573780",
    brandInk: "#fcf8ff",
    accent: "#f2ab5d",
    accentInk: "#26142d",
  },
  {
    id: "graphite",
    label: "墨黑",
    brand: "#1c211c",
    brandInk: "#f7f3e8",
    accent: "#d8ef6b",
    accentInk: "#171a16",
  },
];

/** Palette presets offered inside the builder's demo-mode suggestion chips. */
export const FOLLOW_UP_IDEAS_DEMO = [
  "把主色换成海盐蓝",
  "改名为「山茶小馆」",
  "换成森林绿",
];
