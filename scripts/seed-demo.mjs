#!/usr/bin/env node
/**
 * Populate a running (demo-mode) Forma server with the seven example apps.
 * Run in one terminal: npm run start
 * Then in another:     npm run seed:demo
 *
 * Uses only the public HTTP API, so it exercises the same create + generation
 * pipeline a visitor uses. Existing demo apps with the same names are skipped.
 */
const base = (process.env.FORMA_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");

const SAMPLES = [
  {
    name: "拾光咖啡",
    prompt:
      "做一个有温度的精品咖啡馆在线点单页：展示咖啡和烘焙菜单，可以加入购物袋、调整数量、填写备注并下单，下单后生成取餐码。",
    publish: true,
  },
  {
    name: "一隅专注",
    prompt:
      "做一个极简专注计时器：番茄钟倒计时、今日任务清单、当前任务选择，以及最近七天的专注统计。",
  },
  {
    name: "向北客户簿",
    prompt:
      "做一个轻量 CRM 客户线索管理工具：用看板按阶段管理客户，能新增、编辑和推进线索，并展示管道金额和成交统计。",
  },
  {
    name: "栖木习惯",
    prompt:
      "做一个习惯打卡应用：可以添加和删除习惯，查看最近七天的打卡记录、连续天数和今日完成进度。",
  },
  {
    name: "在场灵感夜",
    prompt:
      "做一个城市创意活动的报名落地页：展示活动亮点和日程，选择票种并填写信息，报名成功后生成电子票。",
  },
  {
    name: "未迟工作室",
    prompt:
      "做一个有设计感的创意工作室官网：包含品牌主张、作品案例、服务介绍和项目咨询表单。",
  },
  {
    name: "小满账本",
    prompt:
      "做一个个人月度记账应用：记录支出和收入，按类型与分类筛选流水，查看本月结余、预算进度和分类占比。",
  },
];

async function main() {
  const statusResponse = await fetch(`${base}/api/status`).catch(() => null);
  if (!statusResponse?.ok) {
    throw new Error(`Forma is not reachable at ${base}. Start it before seeding.`);
  }
  const status = await statusResponse.json();
  if (status.engine.mode !== "demo") {
    throw new Error(
      "seed:demo only runs when the server is in demo mode. Unset AI_API_KEY (or use a separate server) first.",
    );
  }
  const existing = (await (await fetch(`${base}/api/projects`)).json()).projects ?? [];
  const names = new Set(existing.map((project) => project.name));

  for (const sample of SAMPLES) {
    if (names.has(sample.name)) {
      console.log(`· skip 「${sample.name}」 (already exists)`);
      continue;
    }
    const createdResponse = await fetch(`${base}/api/projects`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ prompt: sample.prompt }),
    });
    const createdPayload = await createdResponse.json();
    if (!createdResponse.ok || !createdPayload.project) {
      throw new Error(`Could not create 「${sample.name}」: ${JSON.stringify(createdPayload)}`);
    }
    const projectId = createdPayload.project.id;
    const generationResponse = await fetch(`${base}/api/projects/${projectId}/generate`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    if (!generationResponse.ok || !generationResponse.body) {
      throw new Error(`Generation request failed for 「${sample.name}」 (HTTP ${generationResponse.status})`);
    }
    const reader = generationResponse.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let result = null;
    let error = null;
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline = buffer.indexOf("\n");
      while (newline >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line) {
          const event = JSON.parse(line);
          if (event.type === "done") result = event.project;
          if (event.type === "error") error = event;
        }
        newline = buffer.indexOf("\n");
      }
    }
    if (!result) {
      throw new Error(`Could not generate 「${sample.name}」: ${error?.message || "no result"}`);
    }
    let slug = null;
    if (sample.publish) {
      const publishResponse = await fetch(`${base}/api/projects/${projectId}/publish`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ published: true }),
      });
      if (!publishResponse.ok) {
        throw new Error(`Could not publish 「${sample.name}」 (HTTP ${publishResponse.status})`);
      }
      slug = (await publishResponse.json()).project?.slug ?? null;
    }
    console.log(
      `✓ 「${result.name}」 v${result.version} · ${projectId}${sample.publish ? ` · /p/${slug || "(published)"}` : ""}`,
    );
  }
  console.log("\nDemo workspace is ready.");
}

main().catch((error) => {
  console.error(`\nSeed failed — ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
