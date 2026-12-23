#!/usr/bin/env node
/**
 * Offline integration check for the real AI provider path.
 *
 * Starts a tiny OpenAI-compatible mock and a second Forma server configured
 * with AI_API_KEY, then verifies planning → code → static validation → edit
 * → persistence through the browser. No paid key or external network needed.
 *
 * Prerequisite: npm run build
 * Run: npm run test:ai
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import path from "node:path";
import { chromium } from "playwright-core";

let NEXT_PORT = Number(process.env.AI_E2E_PORT || 0);
let MOCK_PORT = Number(process.env.AI_E2E_MOCK_PORT || 0);
let BASE = "";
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
const nextBin = path.join(process.cwd(), "node_modules", "next", "dist", "bin", "next");
const tempDataDir = path.join(process.cwd(), "data", "ai-e2e");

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

async function waitForHttp(url, timeout, label) {
  const deadline = Date.now() + timeout;
  while (Date.now() < deadline) {
    try {
      await fetch(url);
      return;
    } catch {
      // Not ready yet.
    }
    await sleep(250);
  }
  throw new Error(`Timed out waiting for ${label} at ${url}`);
}

async function stopChild(child) {
  if (!child || child.exitCode !== null) return;
  await new Promise((resolve) => {
    const timer = setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        // Already gone.
      }
      resolve();
    }, 4000);
    child.once("exit", () => {
      clearTimeout(timer);
      resolve();
    });
    try {
      child.kill();
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

async function main() {
  if (!fs.existsSync(nextBin) || !fs.existsSync(path.join(process.cwd(), ".next", "BUILD_ID"))) {
    throw new Error('No production build found. Run "npm run build" before "npm run test:ai".');
  }
  if (!executablePath) throw new Error("Chrome/Chromium was not found. Set CHROME_PATH.");
  if (!NEXT_PORT) NEXT_PORT = await freePort();
  if (!MOCK_PORT) MOCK_PORT = await freePort();
  BASE = `http://127.0.0.1:${NEXT_PORT}`;

  fs.rmSync(tempDataDir, { recursive: true, force: true });

  let mock = null;
  let server = null;
  let browser = null;
  let context = null;
  let projectId = null;
  let mockLogs = "";
  let serverLogs = "";

  try {
    mock = spawn(process.execPath, [path.join("scripts", "mock-ai.mjs")], {
      cwd: process.cwd(),
      env: { ...process.env, MOCK_AI_PORT: String(MOCK_PORT) },
      stdio: ["ignore", "pipe", "pipe"],
    });
    mock.stdout.on("data", (chunk) => {
      mockLogs += chunk.toString();
    });
    mock.stderr.on("data", (chunk) => {
      mockLogs += chunk.toString();
    });

    server = spawn(
      process.execPath,
      [nextBin, "start", "-p", String(NEXT_PORT)],
      {
        cwd: process.cwd(),
        env: {
          ...process.env,
          AI_API_KEY: "mock-key-for-local-test",
          AI_BASE_URL: `http://127.0.0.1:${MOCK_PORT}/v1`,
          AI_MODEL: "mock-builder",
          DATA_DIR: tempDataDir,
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );
    server.stdout.on("data", (chunk) => {
      serverLogs += chunk.toString();
    });
    server.stderr.on("data", (chunk) => {
      serverLogs += chunk.toString();
    });

    await waitForHttp(`http://127.0.0.1:${MOCK_PORT}/`, 15000, "mock model");
    await waitForHttp(`${BASE}/api/status`, 30000, "Forma AI server");
    const status = await (await fetch(`${BASE}/api/status`)).json();
    expect(status.engine.mode === "ai", "独立服务读取到 AI_API_KEY 并切换到 AI 模式");

    browser = await chromium.launch({ executablePath, headless: true });
    context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    const page = await context.newPage();
    const pageErrors = [];
    page.on("pageerror", (error) => pageErrors.push(`pageerror: ${error.message}`));
    page.on("console", (message) => {
      if (message.type() === "error") pageErrors.push(`console: ${message.text()}`);
    });

    await page.goto(BASE, { waitUntil: "networkidle" });
    expect((await page.locator(".engine-pill").innerText()).includes("AI 已连接"), "首页状态明确显示 AI 已连接");
    await page.locator("#prompt-input").fill(
      "做一个随手记灵感的小应用：可以添加便签，标记完成或删除，刷新后记录还在。",
    );
    await page.locator(".prompt-submit").click();
    await page.waitForURL(/\/build\/[a-f0-9]+$/, { timeout: 15000 });
    projectId = page.url().split("/build/")[1];
    await page.waitForSelector("iframe.preview-frame", { timeout: 30000 });
    let frame = page.frameLocator("iframe.preview-frame");
    await frame.locator("#note").waitFor({ timeout: 15000 });

    expect((await page.locator(".builder-name-input").inputValue()) === "灵感便签", "规划阶段返回的名称写入项目");
    expect((await frame.locator("h1").innerText()).includes("灵感便签"), "模型返回的完整 HTML 应用已进入预览");
    expect((await page.locator(".builder-engine").innerText()).includes("AI 已连接"), "工作台显示当前生成引擎");

    await frame.locator("#note").fill("给周五的分享准备一个开场");
    await frame.locator("#add").click();
    expect((await frame.locator("#list li").count()) === 1, "AI 生成的应用可以真实添加便签");
    const saved = await wait(async () => {
      const response = await context.request.get(`${BASE}/api/projects/${projectId}`);
      const project = (await response.json()).project;
      const raw = project.previewData["forma:ai-notes:v1"];
      return raw && raw.includes("给周五的分享准备一个开场") ? project : null;
    }, 8000);
    expect(Boolean(saved), "AI 应用的 localStorage 数据自动保存到服务器");

    await page.locator("#followup-input").fill("增加一个清空已完成按钮，并把主色换成海蓝色");
    await page.locator("#followup-input").press("Enter");
    await page.waitForFunction(
      () => document.querySelector(".tab-count")?.textContent?.trim() === "2",
      { timeout: 30000 },
    );
    await page.waitForTimeout(900);
    frame = page.frameLocator("iframe.preview-frame");
    await frame.locator("#note").waitFor({ timeout: 10000 });
    expect((await frame.locator("h1").innerText()).includes("已更新"), "第二轮对话修改产出了新版本");
    expect((await frame.locator("#reset").count()) === 1, "模型按修改要求新增了真实可用的清空按钮");
    expect((await frame.locator("#list li").count()) === 1, "修改代码后旧 localStorage 数据仍被保留");
    const buttonColor = await frame
      .locator(".composer button")
      .first()
      .evaluate((element) => getComputedStyle(element).backgroundColor);
    expect(buttonColor === "rgb(37, 76, 200)", "模型按修改要求将主色改为海蓝色");

    await frame.locator("#list .tick").click();
    await page.waitForTimeout(700);
    await frame.locator("#reset").click();
    expect((await frame.locator("#count").innerText()).includes("0 条想法"), "AI 新增的清空按钮执行正确");
    await page.waitForTimeout(1000);
    await page.reload({ waitUntil: "networkidle" });
    frame = page.frameLocator("iframe.preview-frame");
    await frame.locator("#note").waitFor({ timeout: 15000 });
    expect((await frame.locator("#count").innerText()).includes("0 条想法"), "修改后的 AI 应用刷新后仍保留新功能与状态");
    expect((await frame.locator("h1").innerText()).includes("已更新"), "刷新后仍加载最新 AI 版本");

    expect(mockLogs.includes("plan ·") || mockLogs.includes(": plan"), "模型调用包含结构规划阶段");
    expect(mockLogs.includes(": code"), "模型调用包含完整代码生成阶段");
    expect(mockLogs.includes(": edit"), "模型调用包含基于现有代码的编辑阶段");
    expect(pageErrors.length === 0, "AI 模式流程没有浏览器错误");
    if (pageErrors.length) console.error(pageErrors);

    console.log(`\nPASS — ${checks} AI-provider assertions completed.`);
  } catch (error) {
    if (serverLogs) console.error("\n--- Forma AI server logs ---\n" + serverLogs.slice(-2500));
    if (mockLogs) console.error("\n--- mock model logs ---\n" + mockLogs.slice(-1500));
    throw error;
  } finally {
    if (projectId && context) {
      await context.request.delete(`${BASE}/api/projects/${projectId}`).catch(() => {});
    }
    if (context) await context.close().catch(() => {});
    if (browser) await browser.close().catch(() => {});
    await stopChild(server);
    await stopChild(mock);
    fs.rmSync(tempDataDir, { recursive: true, force: true });
  }
}

async function wait(check, timeout = 8000, interval = 180) {
  const deadline = Date.now() + timeout;
  let lastError;
  while (Date.now() < deadline) {
    try {
      const result = await check();
      if (result) return result;
    } catch (error) {
      lastError = error;
    }
    await sleep(interval);
  }
  throw lastError || new Error("Timed out waiting for condition");
}

main().catch((error) => {
  console.error(`\nFAIL — ${error instanceof Error ? error.message : String(error)}`);
  if (error instanceof Error && error.stack) {
    console.error(error.stack.split("\n").slice(1, 4).join("\n"));
  }
  process.exit(1);
});
