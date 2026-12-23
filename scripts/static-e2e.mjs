#!/usr/bin/env node
/**
 * End-to-end check for the browser-only online playground (docs/).
 *
 *   npm run test:static
 *   STATIC_DEMO_URL=https://rushansishui.github.io/forma-ai-app-studio/ npm run test:static
 *
 * With no env it serves docs/ on a local ephemeral port; with STATIC_DEMO_URL
 * it runs the same checks against the deployed GitHub Pages site.
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { chromium } from "playwright-core";

const REMOTE = process.env.STATIC_DEMO_URL || "";
const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].filter(Boolean);
const executablePath = CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));

let checks = 0;
function expect(condition, label) {
  assert.ok(condition, label);
  checks += 1;
  console.log(`  ✓ ${label}`);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
};

function startStaticServer(root) {
  return new Promise((resolve) => {
    const server = http.createServer((request, response) => {
      let pathname;
      try {
        pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      } catch {
        response.writeHead(400);
        response.end("Bad request");
        return;
      }
      if (pathname === "/") pathname = "/index.html";
      const target = path.resolve(root, `.${pathname}`);
      if (!target.startsWith(path.resolve(root) + path.sep)) {
        response.writeHead(403);
        response.end("Forbidden");
        return;
      }
      if (!fs.existsSync(target) || !fs.statSync(target).isFile()) {
        response.writeHead(404);
        response.end("Not found");
        return;
      }
      response.writeHead(200, {
        "Content-Type": MIME[path.extname(target).toLowerCase()] || "application/octet-stream",
        "Cache-Control": "no-store",
      });
      fs.createReadStream(target).pipe(response);
    });
    server.listen(0, "127.0.0.1", () => {
      const address = server.address();
      resolve({ server, url: `http://127.0.0.1:${address.port}/` });
    });
  });
}

async function main() {
  if (!executablePath) throw new Error("Chrome/Chromium was not found. Set CHROME_PATH.");
  let localServer = null;
  let base = REMOTE;
  if (!base) {
    const started = await startStaticServer(path.join(process.cwd(), "docs"));
    localServer = started.server;
    base = started.url;
  }
  base = base.replace(/\/+$/, "") + "/";
  console.log(`Testing ${REMOTE ? "deployed" : "local"} playground at ${base}`);

  const browser = await chromium.launch({ executablePath, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  const pageErrors = [];
  page.on("pageerror", (error) => pageErrors.push(`pageerror: ${error.message}`));
  page.on("console", (message) => {
    if (message.type() === "error") pageErrors.push(`console: ${message.text()}`);
  });

  try {
    const response = await page.goto(base, { waitUntil: "networkidle", timeout: 60000 });
    expect(response?.status() === 200, "在线试玩页返回 HTTP 200");
    expect((await page.title()).includes("在线试玩"), "页面标题标明在线试玩");
    expect((await page.locator("h1").innerText()).includes("把一句想法"), "首页主标题可见");
    expect((await page.locator(".tcard").count()) === 8, "展示 7 个模板卡 + 1 个自定义想法入口");
    expect(
      await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      "1440px 首页无横向溢出",
    );

    await page.locator('[data-use-template="cafe"]').click();
    await page.waitForTimeout(520);
    expect((await page.locator("#prompt").inputValue()).includes("咖啡馆"), "点击模板会把提示词带入输入框");
    await page.locator("#generateBtn").click();
    await page.waitForTimeout(240);
    expect(await page.locator("#studio").isVisible(), "生成后工作台出现");
    expect(await page.locator("#skeleton").isVisible(), "生成过程中展示沙箱预览骨架");
    expect((await page.locator(".gen-step").count()) === 4, "生成过程展示四个阶段步骤");

    let frame = page.frameLocator("#previewFrame");
    await frame.locator("#navBagBtn").waitFor({ timeout: 12000 });
    expect((await page.locator("#studioName").innerText()) === "拾光咖啡", "模板匹配结果写入工作台标题");
    expect((await frame.locator("h1").innerText()).length > 0, "真实交互应用被写进预览 iframe");
    expect(
      await page.evaluate(() => {
        const iframe = document.querySelector("#previewFrame");
        return iframe && iframe.getAttribute("sandbox")?.includes("allow-scripts") && !iframe.getAttribute("sandbox")?.includes("allow-same-origin");
      }),
      "应用运行在不透明源的 sandbox iframe 中",
    );
    expect((await frame.locator("body").evaluate(() => location.origin)) === "null", "生成应用没有 Forma 的同源权限");

    await frame.locator(".add-btn").first().click();
    await page.waitForTimeout(500);
    expect((await frame.locator("#navBagBtn").innerText()).replace(/\s+/g, " ").trim() === "购物袋 1", "预览内真实交互生效并保存");
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("forma-static-workspace-v1") || "null"));
    expect(Boolean(saved?.data?.["forma:cafe:v1"]?.includes("latte")), "应用数据快照写入浏览器本地存储");

    await page.reload({ waitUntil: "networkidle" });
    await page.locator("#studio").waitFor({ state: "visible", timeout: 12000 });
    frame = page.frameLocator("#previewFrame");
    await frame.locator("#navBagBtn").waitFor({ timeout: 12000 });
    expect((await frame.locator("#navBagBtn").innerText()).replace(/\s+/g, " ").trim() === "购物袋 1", "刷新后工作台恢复上次应用及数据");

    await page.locator("#followup").fill("把主色换成海盐蓝");
    await page.locator("#followup").press("Enter");
    await page.waitForFunction(() => document.querySelector("#followup")?.disabled === false, { timeout: 12000 });
    await page.waitForTimeout(500);
    frame = page.frameLocator("#previewFrame");
    await frame.locator("#navBagBtn").waitFor({ timeout: 12000 });
    expect((await frame.locator("#forma-theme-override").innerText()).includes("#254cc8"), "对话修改可以更新主题色");
    expect((await frame.locator("#navBagBtn").innerText()).replace(/\s+/g, " ").trim() === "购物袋 1", "修改主题后应用数据仍然保留");

    await page.locator("#followup").fill("增加一个搜索功能");
    await page.locator("#followup").press("Enter");
    await page.waitForTimeout(320);
    expect((await page.locator("#chatScroll .agent-text").last().innerText()).includes("演示引擎"), "超出演示引擎能力的请求会得到诚实提示");

    await page.locator('.tab[data-tab="data"]').click();
    await page.waitForTimeout(220);
    expect((await page.locator("#dataView").innerText()).includes("forma:cafe:v1"), "数据标签展示真实 localStorage 快照");
    await page.locator('.tab[data-tab="code"]').click();
    await page.waitForTimeout(180);
    expect((await page.locator("#codeView").innerText()).includes("<!doctype html>"), "代码标签展示完整 HTML");
    expect((await page.locator("#codeStats").innerText()).includes("行"), "代码标签展示行数与体积");
    await page.locator('.tab[data-tab="preview"]').click();

    const downloadPromise = page.waitForEvent("download");
    await page.locator("#downloadBtn").click();
    const download = await downloadPromise;
    expect(download.suggestedFilename().endsWith(".html"), "下载按钮导出 HTML 文件");

    await page.locator("#newBtn").click();
    await page.waitForTimeout(250);
    expect(!(await page.locator("#studio").isVisible()), "新建应用后回到干净的首页输入状态");
    expect((await page.evaluate(() => localStorage.getItem("forma-static-workspace-v1"))) === null, "新建应用会清除上一个浏览器本地工作区");

    await context.close();
    const mobileContext = await browser.newContext({
      viewport: { width: 390, height: 844 },
      isMobile: true,
      hasTouch: true,
    });
    const mobilePage = await mobileContext.newPage();
    await mobilePage.goto(base, { waitUntil: "networkidle", timeout: 60000 });
    expect(
      await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1),
      "390px 移动端在线试玩无横向溢出",
    );
    expect((await mobilePage.locator(".tcard").count()) === 8, "移动端模板卡全部渲染");
    await mobileContext.close();

    expect(pageErrors.length === 0, "在线试玩流程没有浏览器错误");
    if (pageErrors.length) console.error(pageErrors);
    console.log(`\nPASS — ${checks} static playground assertions completed.`);
  } catch (error) {
    if (pageErrors.length) console.error(pageErrors);
    throw error;
  } finally {
    await context.close().catch(() => {});
    await browser.close().catch(() => {});
    if (localServer) await new Promise((resolve) => localServer.close(resolve));
  }
}

main().catch((error) => {
  console.error(`\nFAIL — ${error instanceof Error ? error.message : String(error)}`);
  if (error instanceof Error && error.stack) console.error(error.stack.split("\n").slice(1, 4).join("\n"));
  process.exit(1);
});
