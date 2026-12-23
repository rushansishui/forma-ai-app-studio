#!/usr/bin/env node
/**
 * Static regression checks for the seven bundled interactive templates.
 * Run with: npm run check:templates
 */
import fs from "node:fs";
import path from "node:path";

const TEMPLATE_DIR = path.join(process.cwd(), "templates");
const REQUIRED = {
  cafe: { key: "forma:cafe:v1", markers: ["navBagBtn", "checkoutBtn", "closeCart"] },
  focus: { key: "forma:focus:v1", markers: ["primaryTimerBtn", "taskInput", "timerDigits"] },
  crm: { key: "forma:crm:v1", markers: ["newLeadBtn", "leadSearch", "leadForm"] },
  habit: { key: "forma:habit:v1", markers: ["openAdd", "habitName", "habitList"] },
  event: { key: "forma:event:v1", markers: ["fName", "fContact", "signupForm"] },
  studio: { key: "forma:studio:v1", markers: ["cName", "cEmail", "contactForm"] },
  budget: { key: "forma:budget:v1", markers: ["openAdd", "txAmount", "txForm"] },
};

let failures = 0;

function fail(template, message) {
  failures += 1;
  console.error(`  ✗ ${template}: ${message}`);
}

function checkTemplate(id, expectation) {
  const file = path.join(TEMPLATE_DIR, `${id}.html`);
  console.log(`\n${id}.html`);
  if (!fs.existsSync(file)) {
    fail(id, "file is missing");
    return;
  }
  const raw = fs.readFileSync(file, "utf8");
  const problems = [];
  if (!/^\s*<!doctype html>/i.test(raw)) problems.push("missing doctype");
  if (!/<\/html>\s*$/i.test(raw)) problems.push("missing closing </html>");
  if (!/<head[\s>]/i.test(raw) || !/<body[\s>]/i.test(raw)) {
    problems.push("missing head or body");
  }
  const appNames = raw.match(/\{\{APP_NAME\}\}/g) ?? [];
  const themeTokens = raw.match(/\{\{THEME_CSS\}\}/g) ?? [];
  if (appNames.length < 1) problems.push("no {{APP_NAME}} placeholder");
  if (themeTokens.length !== 1) problems.push("{{THEME_CSS}} must appear exactly once");
  const otherTokens = [...raw.matchAll(/\{\{(?!APP_NAME\}\}|THEME_CSS\}\})[^}]*\}\}/g)].map(
    (match) => match[0],
  );
  if (otherTokens.length) problems.push(`unexpected placeholders: ${otherTokens.join(", ")}`);
  const headEnd = raw.search(/<\/head>/i);
  const themeAt = raw.indexOf("{{THEME_CSS}}");
  if (themeAt < 0 || headEnd < 0 || themeAt > headEnd) {
    problems.push("{{THEME_CSS}} is not inside <head>");
  }
  if (!raw.includes(expectation.key)) problems.push(`missing localStorage key ${expectation.key}`);
  if (!/localStorage\s*\.\s*getItem/.test(raw) || !/localStorage\s*\.\s*setItem/.test(raw)) {
    problems.push("localStorage getItem/setItem not both used");
  }
  for (const marker of expectation.markers) {
    if (!raw.includes(`id="${marker}"`)) problems.push(`missing control #${marker}`);
  }
  if (/<script[^>]+\bsrc\s*=/i.test(raw)) problems.push("external script is not allowed");
  if (/<link[^>]+rel\s*=\s*["']?stylesheet/i.test(raw)) problems.push("external CSS is not allowed");
  if (/@import\s+(?:url\()?["']?https?:/i.test(raw)) problems.push("remote CSS @import is not allowed");
  if (/url\(\s*["']?https?:/i.test(raw)) problems.push("remote CSS url() is not allowed");
  if (/\b(?:alert|confirm|prompt)\s*\(/.test(raw)) problems.push("blocking browser dialogs are not allowed");
  if (/\b(?:fetch|XMLHttpRequest|WebSocket|EventSource)\b/.test(raw)) {
    problems.push("network APIs are not allowed in templates");
  }
  if (/\bwindow\.(?:parent|top)\b/.test(raw) || /\bparent\.postMessage\b/.test(raw)) {
    problems.push("parent-window access is not allowed");
  }
  if (/\bsessionStorage\b/.test(raw)) problems.push("sessionStorage should not be required");
  if (raw.length > 155_000) problems.push(`template is too large (${raw.length} bytes)`);

  const scripts = [...raw.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(
    (match) => match[1],
  );
  if (scripts.length === 0) problems.push("no inline script found");
  scripts.forEach((script, index) => {
    try {
      // Compile only; nothing from generated/template code executes here.
      new Function(script);
    } catch (error) {
      problems.push(
        `inline script ${index + 1} has a syntax error: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  });

  // Render the way the demo generator does, then make sure no tokens leak out.
  const themeCss =
    '<style id="forma-theme-override">:root{--brand:#254cc8;--brand-ink:#fff;--accent:#f6cd54;--accent-ink:#1d1a10;}</style>';
  const rendered = raw
    .replace(/\{\{APP_NAME\}\}/g, "验收应用")
    .replace(/\{\{THEME_CSS\}\}/g, themeCss);
  if (/\{\{[A-Z_]+\}\}/.test(rendered)) problems.push("unresolved placeholder after render");
  if (!rendered.includes('id="forma-theme-override"')) problems.push("theme override was not injected");

  if (problems.length) {
    problems.forEach((problem) => fail(id, problem));
    return;
  }
  console.log(
    `  ✓ PASS · ${(raw.length / 1024).toFixed(1)} KB · ${scripts.length} inline script(s) · ${appNames.length} app-name slot(s) · theme override OK`,
  );
}

for (const [id, expectation] of Object.entries(REQUIRED)) {
  checkTemplate(id, expectation);
}

const files = fs.readdirSync(TEMPLATE_DIR).filter((name) => name.endsWith(".html"));
const unexpected = files
  .map((name) => name.replace(/\.html$/, ""))
  .filter((id) => !(id in REQUIRED));
if (unexpected.length) {
  failures += 1;
  console.error(`\nUnexpected template files: ${unexpected.join(", ")}`);
}

console.log(
  failures === 0
    ? `\nAll ${Object.keys(REQUIRED).length} bundled templates passed static checks.`
    : `\n${failures} template check(s) failed.`,
);
process.exit(failures === 0 ? 0 : 1);
