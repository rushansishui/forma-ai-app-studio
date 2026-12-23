#!/usr/bin/env node
/**
 * End-to-end acceptance check against a running Forma server (demo engine).
 *
 *   E2E_BASE_URL=http://127.0.0.1:3000 npm run test:e2e
 *
 * Requires Chrome/Chromium (CHROME_PATH optional). The script creates one
 * project through the real UI, exercises generation, persistence, follow-ups,
 * version restore, publishing, public visitor saving, mobile layout and delete,
 * then cleans the project up.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";

const BASE = (process.env.E2E_BASE_URL || "http://127.0.0.1:3000").replace(/\/+$/, "");
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!executablePath) {
  console.error("Chrome/Chromium was not found. Set CHROME_PATH and run again.");
  process.exit(1);
}

const CAFE_PROMPT =
  "做一个有温度的精品咖啡馆在线点单页：展示咖啡和烘焙菜单，可以加入购物袋、调整数量、填写备注并下单，下单后生成取餐码。";

let checks = 0;
function expect(condition, label) {
  assert.ok(condition, label);
  checks += 1;
  console.log(`  ✓ ${label}`);
}
function group(title) {
  console.log(`\n${title}`);
}
const norm = (text) => text.replace(/\s+/g, " ").trim();
const bagText = async (frame) => norm(await frame.locator("#navBagBtn").innerText());

async function pollUntil(check, timeout = 8000, interval = 160) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const value = await check();
      if (value) return value;
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, interval));
  }
  throw lastError instanceof Error ? lastError : new Error("pollUntil timed out");
}

async function main() {
  const statusProbe = await fetch(`${BASE}/api/status`).catch(() => null);
  if (!statusProbe?.ok) {
    throw new Error(`Forma is not reachable at ${BASE}. Start it with "npm run dev" or "npm run start".`);
  }
  const engine = (await statusProbe.json()).engine;
  assert.equal(engine.mode, "demo", "test:e2e expects the demo engine (AI_API_KEY unset)");

  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    permissions: ["clipboard-read", "clipboard-write"],
  });
  const page = await context.newPage();
  const consoleErrors = [];
  const failedResponses = [];
  page.on("pageerror", (error) => consoleErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") consoleErrors.push(`console: ${message.text()}`);
  });
  page.on("response", (response) => {
    if (response.status() >= 400) {
      failedResponses.push(
        `${response.status()} ${response.request().method()} ${response.url()}`,
      );
    }
  });

  let projectId = null;
  let publicPage = null;
  let publicErrors = [];
  let mobileContext = null;

  const getProject = async () => {
    const response = await context.request.get(`${BASE}/api/projects/${projectId}`);
    return (await response.json()).project;
  };

  try {
    group("01 · 首页与创建入口");
    await page.goto(BASE, { waitUntil: "networkidle" });
    expect((await page.locator("h1").innerText()).includes("把一句想法"), "首页主标题可见");
    expect(
      (await page.locator(".template-card:not(.template-cta)").count()) === 7,
      "首页展示 7 个灵感模板",
    );
    let dims = await page.locator("body").evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
    }));
    expect(dims.scrollWidth <= dims.clientWidth + 1, "1440px 首页无横向溢出");

    await page.locator(".template-use").first().click();
    await page.waitForTimeout(600);
    expect(
      (await page.locator("#prompt-input").inputValue()).includes("咖啡馆"),
      "点击灵感模板会把提示词填入输入框",
    );
    await page.locator("#prompt-input").fill(CAFE_PROMPT);
    await page.locator(".prompt-submit").click();
    await page.waitForURL(/\/build\/[a-f0-9]+$/, { timeout: 15000 });
    projectId = page.url().split("/build/")[1];
    expect(Boolean(projectId), "创建应用并进入工作台");

    group("02 · 生成结果与实时预览");
    await page.waitForSelector("iframe.preview-frame", { timeout: 30000 });
    let frame = page.frameLocator("iframe.preview-frame");
    await frame.locator("#navBagBtn").waitFor({ timeout: 15000 });
    await page.waitForFunction(() => document.title.includes("拾光咖啡"), { timeout: 5000 });
    expect((await page.locator(".builder-name-input").inputValue()) === "拾光咖啡", "生成后应用名称更新为模板品牌");
    expect((await page.locator(".chat-msg-agent .agent-text").count()) >= 1, "智能体返回应用说明");
    expect((await page.locator(".generation-card").count()) === 0, "完成后生成进度卡消失");
    expect((await frame.locator("h1").innerText()).length > 0, "iframe 中展示了真实应用页面");

    group("03 · 真实交互与服务器持久化");
    await frame.locator(".add-btn").first().click();
    expect((await bagText(frame)) === "购物袋 1", "在预览中加入商品后购物袋数量更新");
    const saved = await pollUntil(async () => {
      const project = await getProject();
      const raw = project.previewData["forma:cafe:v1"];
      if (!raw) return null;
      try {
        const state = JSON.parse(raw);
        const item = state.cart?.find((entry) => entry.id === "latte");
        return item?.qty === 1 ? project : null;
      } catch {
        return null;
      }
    });
    expect(Boolean(saved.previewData["forma:cafe:v1"]), "预览内 localStorage 快照已自动保存到服务器");

    await page.reload({ waitUntil: "networkidle" });
    frame = page.frameLocator("iframe.preview-frame");
    await frame.locator("#navBagBtn").waitFor({ timeout: 15000 });
    expect((await bagText(frame)) === "购物袋 1", "刷新工作台后购物袋内容仍然存在");

    group("04 · 代码与数据可检查");
    await page.locator(".preview-tab").filter({ hasText: "代码" }).click();
    await page.waitForTimeout(250);
    expect((await page.locator(".code-line").count()) > 1000, "代码视图展示完整 HTML 文档");
    expect((await page.locator(".code-file-badge").innerText()).includes("index.html"), "代码视图标明文件名");
    await page.locator(".tool-text-button").filter({ hasText: "复制" }).click();
    expect((await page.evaluate(() => navigator.clipboard.readText())).startsWith("<!doctype html>"), "复制按钮可复制完整代码");

    await page.locator(".preview-tab").filter({ hasText: "数据" }).click();
    await page.waitForTimeout(250);
    expect((await page.locator(".data-json").innerText()).includes("forma:cafe:v1"), "数据视图展示真实 localStorage 快照");
    expect((await page.locator(".data-stats").innerText()).includes("已同步"), "数据视图显示同步状态");
    await page.locator(".preview-tab").filter({ hasText: "预览" }).click();
    await page.waitForTimeout(200);
    expect((await bagText(frame)) === "购物袋 1", "从数据视图切回预览后应用状态仍在");

    group("05 · 对话修改、配色与数据保留");
    await page.locator("#followup-input").fill("把主色换成海盐蓝");
    await page.locator("#followup-input").press("Enter");
    await page.waitForFunction(
      () => document.querySelector(".tab-count")?.textContent?.trim() === "2",
      { timeout: 15000 },
    );
    await page.waitForTimeout(700);
    frame = page.frameLocator("iframe.preview-frame");
    expect((await frame.locator("#forma-theme-override").innerText()).includes("#254cc8"), "新版本注入海盐蓝主题");
    expect((await bagText(frame)) === "购物袋 1", "更新主题后旧的应用数据没有丢失");
    expect((await page.locator(".agent-text").last().innerText()).includes("主色换成海盐蓝"), "对话中记录了本轮修改摘要");

    await page.locator("#followup-input").fill("增加一个搜索功能");
    await page.locator("#followup-input").press("Enter");
    await page.waitForFunction(
      () => [...document.querySelectorAll(".agent-text")].at(-1)?.textContent?.includes("演示引擎"),
      { timeout: 10000 },
    );
    expect((await getProject()).version === 2, "演示引擎不支持的功能修改不会伪造新版本");
    expect((await page.locator(".retry-banner").count()) === 0, "能力边界提示不会被误标为错误重试");
    expect((await page.locator("#followup-input").isDisabled()) === false, "收到能力边界提示后仍可继续修改");
    await page.waitForTimeout(300);
    await page.locator("#followup-input").fill("改名为「山茶小馆」");
    await page.locator("#followup-input").press("Enter");
    await page.waitForFunction(
      () => document.querySelector(".tab-count")?.textContent?.trim() === "3",
      { timeout: 15000 },
    );
    await page.waitForTimeout(700);
    frame = page.frameLocator("iframe.preview-frame");
    expect((await page.locator(".builder-name-input").inputValue()) === "山茶小馆", "对话改名正确保存为「山茶小馆」");
    expect((await page.title()).includes("山茶小馆"), "浏览器标题跟随应用名称更新");
    expect((await frame.locator("body").innerText()).includes("山茶小馆"), "预览内的模板品牌文案已更新");
    expect((await frame.locator("#forma-theme-override").innerText()).includes("#254cc8"), "改名时保留了上一轮的主色设置");
    expect((await bagText(frame)) === "购物袋 1", "改名后应用数据仍然保留");

    group("06 · 版本回退");
    await page.locator(".preview-tab").filter({ hasText: "历史" }).click();
    await page.waitForTimeout(250);
    expect((await page.locator(".version-card").count()) === 3, "版本历史包含全部三次成功生成");
    const firstVersion = page.locator(".version-card").filter({ hasText: "首次生成" });
    await firstVersion.locator(".version-restore").click();
    await page.waitForSelector(".modal-panel");
    expect((await page.locator(".modal-panel h2").innerText()).includes("v1"), "恢复前出现明确的确认弹窗");
    await page.locator(".modal-panel .button-primary").filter({ hasText: "恢复这个版本" }).click();
    await page.waitForFunction(
      () => document.querySelector(".tab-count")?.textContent?.trim() === "4",
      { timeout: 12000 },
    );
    await page.waitForTimeout(750);
    frame = page.frameLocator("iframe.preview-frame");
    const restored = await getProject();
    expect(restored.version === 4 && restored.versions.length === 4, "恢复操作生成新的最新版本而不删除历史");
    expect((await frame.locator("#forma-theme-override").count()) === 0, "恢复 v1 后原始主题生效");
    expect((await bagText(frame)) === "购物袋 1", "恢复旧版本时应用数据保持不变");

    group("07 · 发布与公开访问");
    await page.locator(".builder-share-btn").click();
    await page.waitForSelector(".share-modal");
    expect((await page.locator(".share-modal").innerText()).includes("发布并生成链接"), "未发布时展示公开访问说明");
    await page.locator(".share-modal .button-primary").filter({ hasText: "发布并生成链接" }).click();
    await page.waitForFunction(
      () => document.querySelector(".share-link-field input")?.value?.includes("/p/app-"),
      { timeout: 10000 },
    );
    const publicUrl = await page.locator(".share-link-field input").inputValue();
    expect(/^https?:\/\/.+\/p\/app-[a-f0-9]+$/.test(publicUrl), "发布后生成唯一公开链接");
    expect((await page.locator(".share-status-row").innerText()).includes("已公开发布"), "分享弹窗显示已发布状态");
    await page.locator(".modal-close").click();

    publicPage = await context.newPage();
    publicPage.on("pageerror", (error) => publicErrors.push(`pageerror: ${error.message}`));
    publicPage.on("console", (message) => {
      if (message.type() === "error") publicErrors.push(`console: ${message.text()}`);
    });
    await publicPage.goto(publicUrl, { waitUntil: "networkidle" });
    expect((await publicPage.title()).includes(restored.name), "公开页标题为发布的应用");
    const sandbox = await publicPage.locator("iframe.public-frame").getAttribute("sandbox");
    expect(sandbox?.includes("allow-scripts") && !sandbox.includes("allow-same-origin"), "公开应用同样运行在不透明源 sandbox iframe");
    frame = publicPage.frameLocator("iframe.public-frame");
    await frame.locator("#navBagBtn").waitFor({ timeout: 15000 });
    expect((await frame.locator("body").evaluate(() => location.origin)) === "null", "公开应用无法访问 Forma 的同源接口");
    expect((await bagText(frame)) === "购物袋 1", "公开页读取到已有应用数据");
    await frame.locator(".add-btn").first().click();
    await publicPage.waitForTimeout(1100);
    expect((await bagText(frame)) === "购物袋 2", "访客在公开页的交互立即生效");
    await publicPage.reload({ waitUntil: "networkidle" });
    frame = publicPage.frameLocator("iframe.public-frame");
    await frame.locator("#navBagBtn").waitFor({ timeout: 15000 });
    expect((await bagText(frame)) === "购物袋 2", "访客刷新公开页后数据仍被保留");
    const publicProject = await getProject();
    const cartState = JSON.parse(publicProject.previewData["forma:cafe:v1"]);
    const latte = cartState.cart.find((item) => item.id === "latte");
    expect(latte?.qty === 2, "公开访客的数据写入同一份服务器持久化快照");
    expect(publicErrors.length === 0, "公开页正常使用期间没有控制台错误");
    publicErrors.length = 0; // The deliberate unpublish check below returns 404.

    group("08 · 取消发布与移动端工作台");
    await page.bringToFront();
    await page.locator(".builder-share-btn").click();
    await page.waitForSelector(".share-modal");
    await page.locator(".share-modal .button-text").filter({ hasText: "取消发布" }).click();
    await page.waitForFunction(
      () => document.querySelector(".share-modal .button-primary")?.textContent?.includes("发布并生成链接"),
      { timeout: 10000 },
    );
    await page.locator(".modal-close").click();
    const goneResponse = await publicPage.reload({ waitUntil: "networkidle" });
    expect(goneResponse?.status() === 404, "取消发布后公开链接立即返回 404");

    mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const mobilePage = await mobileContext.newPage();
    const mobileErrors = [];
    mobilePage.on("pageerror", (error) => mobileErrors.push(error.message));
    await mobilePage.goto(`${BASE}/build/${projectId}`, { waitUntil: "networkidle" });
    await mobilePage.frameLocator("iframe.preview-frame").locator("body").waitFor({ timeout: 15000 });
    dims = await mobilePage.locator("body").evaluate((el) => ({
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      height: el.clientHeight,
    }));
    expect(dims.scrollWidth <= dims.clientWidth + 1, "390px 移动端工作台无横向溢出");
    expect(dims.height <= 844, "移动端工作台使用一屏高度而非整页滚动");
    expect(await mobilePage.locator(".builder-mobile-switch").isVisible(), "移动端出现对话/应用切换器");
    expect(await mobilePage.locator(".preview-pane").isVisible(), "移动端默认展示应用预览");
    expect(!(await mobilePage.locator(".chat-pane").isVisible()), "移动端预览模式下隐藏对话面板");
    await mobilePage.locator(".builder-mobile-switch button").filter({ hasText: "对话" }).click();
    await mobilePage.waitForTimeout(250);
    expect(await mobilePage.locator(".chat-pane").isVisible(), "移动端可切换到对话面板");
    expect(!(await mobilePage.locator(".preview-pane").isVisible()), "移动端对话模式下隐藏预览面板");
    await mobilePage.locator("#followup-input").fill("把主色换成森林绿");
    await mobilePage.locator("#followup-input").press("Enter");
    await mobilePage.waitForFunction(
      () => document.querySelector(".builder")?.classList.contains("mobile-view-preview"),
      { timeout: 15000 },
    );
    await mobilePage.waitForTimeout(700);
    const mf = mobilePage.frameLocator("iframe.preview-frame");
    expect((await mf.locator("#forma-theme-override").innerText()).includes("#214e3c"), "移动端对话修改也会自动回到新版本预览");
    expect(mobileErrors.length === 0, "移动端流程没有页面异常");
    await mobileContext.close();
    mobileContext = null;

    group("09 · 返回首页删除应用");
    await page.goto(BASE, { waitUntil: "networkidle" });
    const card = page.locator(
      `.project-card:has(a.project-cover[href="/build/${projectId}"])`,
    );
    expect((await card.count()) === 1, "新建应用出现在首页工作台");
    expect((await card.locator(".project-thumb iframe").count()) === 1, "首页卡片展示真实应用的缩略预览");
    await card.locator(".project-delete").click();
    await page.waitForSelector(".confirm-modal");
    expect((await page.locator(".confirm-modal").innerText()).includes("永久删除"), "删除应用前有二次确认与后果说明");
    await page.locator(".confirm-modal .button-danger").click();
    await page.waitForFunction(
      (id) => !Array.from(document.querySelectorAll(".project-card a")).some((a) => a.getAttribute("href") === `/build/${id}`),
      projectId,
      { timeout: 10000 },
    );
    const deletedResponse = await context.request.get(`${BASE}/api/projects/${projectId}`);
    expect(deletedResponse.status() === 404, "删除后数据库和接口都不再返回应用");
    projectId = null;

    expect(consoleErrors.length === 0, `桌面端流程没有控制台错误（${consoleErrors.length}）`);
    if (consoleErrors.length) console.error(consoleErrors);

    console.log(`\nPASS — ${checks} browser assertions completed.`);
  } catch (error) {
    try {
      await page.screenshot({ path: path.join("tests", "output", "e2e-failure.png"), fullPage: false });
    } catch {
      // Screenshot is diagnostic only.
    }
    if (consoleErrors.length) console.error("Captured console errors:", consoleErrors);
    if (publicErrors.length) console.error("Captured public-page errors:", publicErrors);
    if (failedResponses.length) {
      console.error("Failed HTTP responses:", [...new Set(failedResponses)].slice(-20));
    }
    try {
      console.error("Project id at failure:", projectId);
      if (projectId) {
        const probe = await context.request.get(`${BASE}/api/projects/${projectId}`);
        console.error(`Project probe: HTTP ${probe.status()}`, (await probe.text()).slice(0, 500));
      }
    } catch (probeError) {
      console.error("Project probe failed:", probeError.message);
    }
    throw error;
  } finally {
    if (projectId) {
      await context.request.delete(`${BASE}/api/projects/${projectId}`).catch(() => {});
    }
    if (mobileContext) await mobileContext.close().catch(() => {});
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
  }
}

main().catch((error) => {
  console.error(`\nFAIL — ${error instanceof Error ? error.message : String(error)}`);
  if (error instanceof Error && error.stack) console.error(error.stack.split("\n").slice(1, 4).join("\n"));
  process.exit(1);
});
