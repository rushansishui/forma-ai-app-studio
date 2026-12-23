/**
 * A tiny OpenAI-compatible server used by the offline AI-provider test.
 * It lets us verify Forma's real provider path (planning → code → static
 * validation → edit) without a paid key or external network dependency.
 *
 * Run: node scripts/mock-ai.mjs
 * Then point AI_BASE_URL at http://127.0.0.1:4010/v1 with any AI_API_KEY.
 */
import http from "node:http";

const port = Number(process.env.MOCK_AI_PORT || 4010);
let requests = 0;

const PLAN = {
  name: "灵感便签",
  description: "把一闪而过的想法收进一张可以随手整理的便签墙。",
  icon: "📝",
  summary: "已经把灵感便签做好了。写下一句话，点一下就能收进便签墙，刷新之后也还在。",
  features: ["随手记一条灵感", "点击完成并保留记录", "数据自动保存", "小屏也顺手"],
};

function appHtml(updated) {
  // Plain concatenation inside the generated app keeps this fixture easy to
  // read. The demo app itself has no external dependencies.
  const resetMarkup = updated
    ? '<button id="reset" class="ghost" type="button">清空已完成</button>'
    : "";
  const titleSuffix = updated ? " · 已更新" : "";
  return `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>灵感便签</title>
<style>
:root{color-scheme:light;--bg:#f4f0e7;--surface:#fffdf8;--ink:#1b1f19;--muted:#777b70;--line:#e1dace;--brand:${updated ? "#254cc8" : "#214e3c"};--brand-ink:#fff}
*{box-sizing:border-box}
body{margin:0;min-height:100vh;padding:34px 20px;background:var(--bg);color:var(--ink);font-family:"PingFang SC","Microsoft YaHei",system-ui,sans-serif}
main{max-width:720px;margin:0 auto}
header{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;margin-bottom:28px}
.eyebrow{color:var(--brand);font-size:11px;font-weight:800;letter-spacing:.15em;margin:0 0 9px}
h1{font-family:"Songti SC","SimSun",Georgia,serif;font-size:clamp(34px,6vw,58px);line-height:1.08;letter-spacing:-.04em;margin:0}
.sub{color:var(--muted);font-size:14px;line-height:1.8;margin:12px 0 0;max-width:480px}
.count{font-variant-numeric:tabular-nums;flex:none;background:var(--surface);border:1px solid var(--line);border-radius:999px;padding:8px 13px;font-size:12px}
.composer{display:flex;gap:8px;padding:8px;background:var(--surface);border:1px solid var(--line);border-radius:20px;box-shadow:0 20px 45px -30px rgba(25,25,18,.4)}
.composer input{flex:1;min-width:0;padding:12px 13px;border:0;outline:0;background:transparent;font:inherit;font-size:15px}
.composer button,.ghost{border:0;border-radius:13px;padding:11px 16px;background:var(--brand);color:var(--brand-ink);font:inherit;font-size:13px;font-weight:700;cursor:pointer}
.composer button:disabled,.ghost:disabled{opacity:.4;cursor:not-allowed}
.toolbar{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:23px 2px 12px;color:var(--muted);font-size:12px}
.ghost{padding:8px 12px;border:1px solid var(--line);background:var(--surface);color:var(--ink);font-size:11px}
ul{list-style:none;padding:0;margin:0;display:grid;gap:10px}
li{display:flex;align-items:center;gap:11px;padding:13px 14px;background:var(--surface);border:1px solid var(--line);border-radius:16px;box-shadow:0 9px 20px -18px rgba(22,22,14,.4)}
.tick{width:24px;height:24px;flex:none;border-radius:50%;border:1px solid var(--line);background:transparent;cursor:pointer;display:grid;place-items:center;font-size:12px;color:var(--brand-ink)}
.done .tick{background:var(--brand);border-color:var(--brand)}
.done .text{text-decoration:line-through;color:var(--muted)}
.text{flex:1;font-size:14px;line-height:1.5;overflow-wrap:anywhere}
.del{width:27px;height:27px;border:0;border-radius:50%;background:transparent;color:#9b9588;font-size:18px;cursor:pointer}
.del:hover{background:#f4e8e1;color:#b04d3d}
.empty{padding:32px 18px;text-align:center;border:1px dashed var(--line);border-radius:16px;color:var(--muted);font-size:13px}
.note{margin-top:17px;color:var(--muted);font-size:11px;line-height:1.7}
button:focus-visible,input:focus-visible{outline:2px solid var(--brand);outline-offset:3px}
@media(max-width:520px){body{padding:22px 14px}header{gap:10px}.sub{font-size:13px}.composer{flex-wrap:wrap}.composer input{flex-basis:100%}.composer button{width:100%}.count{font-size:11px;padding:6px 9px}}
</style>
</head>
<body>
<main>
  <header>
    <div>
      <p class="eyebrow">A SMALL PLACE FOR BIG IDEAS</p>
      <h1>灵感便签${titleSuffix}</h1>
      <p class="sub">把一闪而过的想法先放到这里。不用组织语言，写下一句话就好。</p>
    </div>
    <span class="count" id="count">0 条想法</span>
  </header>
  <form class="composer" id="form">
    <label for="note" style="position:absolute;left:-9999px">写下一个灵感</label>
    <input id="note" maxlength="120" placeholder="今天突然想到……" autocomplete="off">
    <button id="add" type="submit">收进便签</button>
  </form>
  <div class="toolbar"><span id="progress">还没有便签，从第一条开始。</span>${resetMarkup}</div>
  <ul id="list" aria-live="polite"></ul>
  <div class="empty" id="empty">这里还很安静。写下一个想法，让它先有个位置。</div>
  <p class="note">这些便签只保存在你自己的浏览器里，刷新或下次打开时还会在。</p>
</main>
<script>
(function(){
  "use strict";
  var KEY = "forma:ai-notes:v1";
  var state = { notes: [] };
  try {
    var raw = localStorage.getItem(KEY);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.notes)) state = parsed;
    }
  } catch (error) { state = { notes: [] }; }
  var list = document.getElementById("list");
  var empty = document.getElementById("empty");
  var count = document.getElementById("count");
  var progress = document.getElementById("progress");
  var note = document.getElementById("note");
  var add = document.getElementById("add");
  var reset = document.getElementById("reset");
  function esc(value) {
    return String(value).replace(/[&<>"']/g, function(ch) {
      return {"&":"&amp;","<":"&lt;",">":"&gt;","\\"":"&quot;","'":"&#39;"}[ch];
    });
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (error) {}
  }
  function render() {
    var done = state.notes.filter(function(item){ return item.done; }).length;
    count.textContent = state.notes.length + " 条想法";
    progress.textContent = state.notes.length ? "已完成 " + done + " / " + state.notes.length + " 条" : "还没有便签，从第一条开始。";
    empty.style.display = state.notes.length ? "none" : "block";
    if (reset) reset.disabled = done === 0;
    list.innerHTML = state.notes.map(function(item) {
      return '<li class="' + (item.done ? 'done' : '') + '"><button class="tick" type="button" data-done="' + item.id + '" aria-label="' + (item.done ? "标记为未完成" : "标记为已完成") + '">' + (item.done ? "✓" : "") + '</button><span class="text">' + esc(item.text) + '</span><button class="del" type="button" data-del="' + item.id + '" aria-label="删除这条灵感">×</button></li>';
    }).join("");
  }
  document.getElementById("form").addEventListener("submit", function(event) {
    event.preventDefault();
    var value = note.value.trim();
    if (!value) { note.focus(); return; }
    state.notes.unshift({ id: "n-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2,6), text: value.slice(0,120), done: false, createdAt: new Date().toISOString() });
    note.value = "";
    save(); render(); note.focus();
  });
  note.addEventListener("input", function(){ add.disabled = !note.value.trim(); });
  add.disabled = true;
  list.addEventListener("click", function(event) {
    var target = event.target;
    if (!target || !target.getAttribute) return;
    var doneId = target.getAttribute("data-done");
    var delId = target.getAttribute("data-del");
    if (doneId) {
      state.notes.forEach(function(item){ if (item.id === doneId) item.done = !item.done; });
      save(); render();
    } else if (delId) {
      state.notes = state.notes.filter(function(item){ return item.id !== delId; });
      save(); render();
    }
  });
  if (reset) reset.addEventListener("click", function() {
    state.notes = state.notes.filter(function(item){ return !item.done; });
    save(); render();
  });
  render();
})();
</script>
</body>
</html>`;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function sendJson(response, payload, status = 200) {
  const body = JSON.stringify(payload);
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    ...CORS_HEADERS,
  });
  response.end(body);
}

const server = http.createServer(async (request, response) => {
  if (request.method === "OPTIONS") {
    response.writeHead(204, CORS_HEADERS);
    response.end();
    return;
  }
  if (request.method !== "POST" || !request.url?.endsWith("/chat/completions")) {
    sendJson(response, { error: { message: "Not found" } }, 404);
    return;
  }
  let raw = "";
  for await (const chunk of request) raw += chunk;
  let payload;
  try {
    payload = JSON.parse(raw);
  } catch {
    sendJson(response, { error: { message: "Invalid JSON" } }, 400);
    return;
  }
  requests += 1;
  const messages = Array.isArray(payload.messages) ? payload.messages : [];
  const system = String(messages[0]?.content ?? "");
  const allText = messages.map((message) => String(message.content ?? "")).join("\n");
  const isPlan = /strict JSON only|planning a small web app/i.test(system) && !/<html/i.test(allText);
  const isEdit = messages.some((message) => message.role === "assistant" && /<!doctype html>/i.test(String(message.content ?? "")));
  const content = isPlan ? JSON.stringify(PLAN) : appHtml(isEdit);
  console.log(
    `[mock-ai] request #${requests}: ${isPlan ? "plan" : isEdit ? "edit" : "code"} · model=${payload.model} · messages=${messages.length}`,
  );
  sendJson(response, {
    id: `chatcmpl-mock-${requests}`,
    object: "chat.completion",
    created: Math.floor(Date.now() / 1000),
    model: payload.model || "mock-builder",
    choices: [
      {
        index: 0,
        message: { role: "assistant", content },
        finish_reason: "stop",
      },
    ],
    usage: { prompt_tokens: 100, completion_tokens: 100, total_tokens: 200 },
  });
});

server.listen(port, "127.0.0.1", () => {
  console.log(`[mock-ai] listening on http://127.0.0.1:${port}/v1`);
});
