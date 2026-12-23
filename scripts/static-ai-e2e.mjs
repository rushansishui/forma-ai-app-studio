#!/usr/bin/env node
/**
 * Browser-side BYOK AI acceptance test for the static/GitHub Pages playground.
 *
 * Starts a CORS-enabled local mock OpenAI-compatible server and a local static
 * server, configures a key through the same dialog a visitor uses, then checks
 * plan → code → validation → edit → permission-preserving persistence.
 *
 * Run: npm run test:ai:browser
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";
import { chromium } from "playwright-core";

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
const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
};

let checks = 0;
function expect(condition, label) {
  assert.ok(condition, label);
  checks += 1;
  console.log(`  ✓ ${label}`);
}
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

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
      if (!target.startsWith(path.resolve(root) + path.sep) || !fs.existsSync(target) || !fs.statSync(target).isFile()) {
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
    server.listen(0, "127.0.0.1", () => resolve({ server, url: `http://127.0.0.1:${server.address().port}/` }));
  });
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try { child.kill("SIGKILL"); } catch {}
      resolve();
    }, 4000);
    child.once("exit", () => { clearTimeout(timer); resolve(); });
    try { child.kill(); } catch { clearTimeout(timer); resolve(); }
  });
}

async function main() {
  if (!executablePath) throw new Error("Chrome/Chromium was not found. Set CHROME_PATH.");
  const mockPort = await freePort();
  let mock = null;
  let mockLogs = "";
  let staticServer = null;
  let browser = null;
  const startedLocal = await startStaticServer(path.join(process.cwd(), "docs"));
  staticServer = startedLocal.server;

  try {
    mock = spawn(process.execPath, [path.join("scripts", "mock-ai.mjs")], {
      cwd: process.cwd(),
      env: { ...process.env, MOCK_AI_PORT: String(mockPort) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    mock.stdout.on("data", (chunk) => { mockLogs += chunk.toString(); });
    mock.stderr.on("data", (chunk) => { mockLogs += chunk.toString(); });
    for (let i = 0; i < 40; i += 1) {
      try {
        await fetch(`http://127.0.0.1:${mockPort}/`);
        break;
      } catch {
        await sleep(150);
      }
    }

    browser = await chromium.launch({ executablePath, headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(`pageerror: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") pageErrors.push(`console: ${message.text()}`);
    });

    await page.goto(startedLocal.url, { waitUntil: "networkidle" });
    expect((await page.locator("#aiToggle").innerText()).trim() === "演示引擎", "初始状态使用演示引擎");
    await page.locator("#aiToggle").click();
    expect(await page.locator("#aiDialog").evaluate((el) => el.open), "AI 设置对话框可以打开");
    expect((await page.locator("#aiBaseUrl").inputValue()).includes("api.openai.com"), "默认给出 OpenAI 预设");

    await page.locator('[data-ai-preset="custom"]').click();
    await page.locator("#aiBaseUrl").fill(`http://127.0.0.1:${mockPort}/v1`);
    await page.locator("#aiModel").fill("mock-builder");
    await page.locator("#aiKey").fill("");
    await page.locator("#aiForm button[type=submit]").click();
    await page.waitForTimeout(120);
    expect((await page.locator("#aiDialogError").innerText()).includes("API Key"), "缺少 Key 时会给出校验提示");
    await page.locator("#aiKey").fill("mock-key-for-browser-test");
    await page.locator("#aiForm button[type=submit]").click();
    await page.waitForTimeout(220);
    expect((await page.locator("#aiToggle").innerText()).includes("AI 已连接"), "保存设置后显示 AI 已连接");
    expect(
      (await page.evaluate(() => sessionStorage.getItem("forma-static-ai-config-v1") || "")).includes("mock-builder"),
      "Key 与模型配置只写入当前标签页的 sessionStorage",
    );
    expect(
      (await page.evaluate(() => localStorage.getItem("forma-static-ai-config-v1"))) === null,
      "Key 不会写入持久的 localStorage",
    );

    await page.locator("#prompt").fill("做一个随手记灵感的小应用：可以添加便签，标记完成或删除，刷新后记录还在。");
    await page.locator("#generateBtn").click();
    await page.waitForTimeout(300);
    expect(await page.locator("#studio").isVisible(), "真实 AI 生成时工作台出现");
    expect((await page.locator("#agentSub").innerText()).includes("mock-builder"), "工作台状态标明正在使用真实 AI");
    let frame = page.frameLocator("#previewFrame");
    await frame.locator("#note").waitFor({ timeout: 30000 });
    await page.waitForTimeout(900); // let the smooth scroll to the studio finish
    expect((await frame.locator("h1").innerText()).trim() === "灵感便签", "模型返回的完整 HTML 应用已进入预览");
    expect((await page.locator("#studioName").innerText()).trim() === "灵感便签", "规划阶段返回的应用名称写入工作台");
    expect((await page.locator("#agentSub").innerText()).includes("mock-builder"), "工作台标明当前生成模型");

    await frame.locator("#note").fill("给周五的分享准备一个开场");
    await page.waitForTimeout(70);
    await frame.locator("#add").click();
    await frame.locator("#list li").waitFor({ timeout: 6000 });
    await page.waitForFunction(() => {
      const raw = localStorage.getItem("forma-static-workspace-v1");
      if (!raw) return false;
      return JSON.parse(raw).data?.["forma:ai-notes:v1"]?.includes("给周五的分享准备一个开场");
    }, { timeout: 6000 });
    expect((await frame.locator("#count").innerText()).includes("1 条想法"), "AI 生成的应用可以真实添加便签");
    expect(
      await page.evaluate(() => JSON.parse(localStorage.getItem("forma-static-workspace-v1")).engine === "ai"),
      "工作区记录当前应用由真实 AI 生成",
    );

    await page.locator("#followup").fill("增加一个清空已完成按钮，并把主色换成海蓝色");
    await page.locator("#followup").press("Enter");
    await page.waitForFunction(() => document.querySelector("#followup")?.disabled === false, { timeout: 30000 });
    await page.waitForTimeout(850);
    frame = page.frameLocator("#previewFrame");
    await frame.locator("h1").waitFor({ timeout: 10000 });
    expect((await frame.locator("h1").innerText()).includes("已更新"), "真实 AI 对话修改产出新版本");
    expect((await frame.locator("#reset").count()) === 1, "模型按修改要求新增真实可用的清空按钮");
    expect((await frame.locator("#list li").count()) === 1, "AI 修改代码后旧 localStorage 数据仍然保留");
    expect(
      (await frame.locator(".composer button").first().evaluate((el) => getComputedStyle(el).backgroundColor)) === "rgb(37, 76, 200)",
      "模型按修改要求将主色换成海蓝色",
    );
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem("forma-static-workspace-v1")));
    expect(Boolean(saved?.code?.includes("清空已完成")), "最新 AI 生成的代码被保存到浏览器工作区");
    expect(Boolean(saved?.data?.["forma:ai-notes:v1"]?.includes("给周五的分享准备一个开场")), "修改后的数据快照同样持久化");

    await page.reload({ waitUntil: "networkidle" });
    await page.waitForTimeout(1100);
    frame = page.frameLocator("#previewFrame");
    await frame.locator("#note").waitFor({ timeout: 15000 });
    expect((await frame.locator("h1").innerText()).includes("已更新"), "刷新后恢复最新 AI 版本");
    expect((await frame.locator("#list li").count()) === 1, "刷新后 AI 应用数据仍在");
    expect((await page.locator("#aiToggle").innerText()).includes("AI 已连接"), "同一标签页刷新后 sessionStorage 中的 AI 配置仍在");
    expect((await page.locator("#agentSub").innerText()).includes("AI 生成"), "恢复的 AI 应用显示正确来源");

    await page.locator("#aiToggle").click();
    await page.locator("#aiDisconnect").click();
    await page.waitForTimeout(350);
    expect((await page.locator("#aiToggle").innerText()).includes("演示引擎"), "断开后回到演示引擎");
    expect(await page.locator("#followup").isDisabled(), "断开 AI 后已生成应用不可继续 AI 修改");
    expect((await frame.locator("h1").innerText()).includes("已更新"), "断开 AI 不会影响已生成应用的预览");
    expect(
      (await page.evaluate(() => sessionStorage.getItem("forma-static-ai-config-v1"))) === null,
      "断开 AI 会立即清除当前标签页里的 Key 配置",
    );

    expect(pageErrors.length === 0, "浏览器 AI 流程没有页面错误或控制台错误");
    if (pageErrors.length) console.error(pageErrors);
    expect(mockLogs.includes(": plan"), "浏览器调用了规划阶段");
    expect(mockLogs.includes(": code"), "浏览器调用了代码生成阶段");
    expect(mockLogs.includes(": edit"), "浏览器调用了基于现有代码的编辑阶段");

    await context.close();
    console.log(`\nPASS — ${checks} browser-side BYOK AI assertions completed.`);
  } catch (error) {
    if (mockLogs) console.error("\n--- mock model logs ---\n" + mockLogs.slice(-1500));
    throw error;
  } finally {
    if (browser) await browser.close().catch(() => {});
    await stopChild(mock);
    if (staticServer) await new Promise((resolve) => staticServer.close(resolve));
  }
}

main().catch((error) => {
  console.error(`\nFAIL — ${error instanceof Error ? error.message : String(error)}`);
  if (error instanceof Error && error.stack) console.error(error.stack.split("\n").slice(1, 4).join("\n"));
  process.exit(1);
});
