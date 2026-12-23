/* Forma online playground — demo engine + optional browser-side BYOK AI. */
(function () {
  "use strict";

  var DATA = window.FORMA_DEMO_DATA;
  if (!DATA || !Array.isArray(DATA.templates)) {
    document.body.innerHTML = '<p style="padding:30px;font-family:sans-serif">模板数据加载失败，请刷新页面。</p>';
    return;
  }

  var WORKSPACE_KEY = "forma-static-workspace-v1";
  var AI_CONFIG_KEY = "forma-static-ai-config-v1";
  var byId = {};
  DATA.templates.forEach(function (template) { byId[template.id] = template; });
  var paletteById = {};
  DATA.palettes.forEach(function (palette) { paletteById[palette.id] = palette; });

  var $ = function (selector, root) { return (root || document).querySelector(selector); };
  var $$ = function (selector, root) { return Array.prototype.slice.call((root || document).querySelectorAll(selector)); };
  var sleep = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };
  var reducedMotion = function () { return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches; };

  var promptEl = $("#prompt");
  var generateBtn = $("#generateBtn");
  var generateLabel = $("#generateLabel");
  var composerError = $("#composerError");
  var templateGrid = $("#templateGrid");
  var studio = $("#studio");
  var studioNav = $("#studioNav");
  var studioName = $("#studioName");
  var studioIcon = $("#studioIcon");
  var savePill = $("#savePill");
  var newBtn = $("#newBtn");
  var chatScroll = $("#chatScroll");
  var followupEl = $("#followup");
  var followCount = $("#followCount");
  var sendBtn = $("#sendBtn");
  var suggestRow = $("#suggestRow");
  var skeleton = $("#skeleton");
  var stageTitle = $("#stageTitle");
  var stageDetail = $("#stageDetail");
  var stageWrap = $("#stageWrap");
  var appStage = $("#appStage");
  var previewFrame = $("#previewFrame");
  var codeView = $("#codeView");
  var codeStats = $("#codeStats");
  var dataKeys = $("#dataKeys");
  var dataSize = $("#dataSize");
  var dataView = $("#dataView");
  var clearDataBtn = $("#clearDataBtn");
  var refreshBtn = $("#refreshBtn");
  var downloadBtn = $("#downloadBtn");
  var miniToast = $("#miniToast");
  var aiToggle = $("#aiToggle");
  var aiToggleLabel = $("#aiToggleLabel");
  var heroEngineNote = $("#heroEngineNote");
  var heroEngineText = $("#heroEngineText");
  var composerHintText = $("#composerHintText");
  var agentSub = $("#agentSub");
  var previewError = $("#previewError");
  var previewErrorText = $("#previewErrorText");
  var aiDialog = $("#aiDialog");
  var aiForm = $("#aiForm");
  var aiDialogClose = $("#aiDialogClose");
  var aiDialogError = $("#aiDialogError");
  var aiBaseUrl = $("#aiBaseUrl");
  var aiModel = $("#aiModel");
  var aiKey = $("#aiKey");
  var aiMaxTokens = $("#aiMaxTokens");
  var aiDisconnect = $("#aiDisconnect");

  var current = null;
  var aiConfig = null;
  var busy = false;
  var busyKind = null;
  var busyStep = 0;
  var busyDetail = "";
  var busyIsAI = false;
  var token = 0;
  var activeTab = "preview";
  var viewMode = "desktop";
  var toastTimer = null;
  var savedPillTimer = null;
  var pendingData = null;
  var pendingDataTimer = null;

  var STAGES = [
    { label: "理解想法", detail: "正在理解你的想法，挑选合适的起点" },
    { label: "规划结构", detail: "正在规划页面结构与关键交互路径" },
    { label: "搭建应用", detail: "正在编写界面、状态和持久化逻辑" },
    { label: "校验预览", detail: "正在检查并准备可以直接操作的应用" },
  ];

  function escapeHtml(value) {
    return String(value == null ? "" : value)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function sanitizeAppName(value, fallback) {
    var cleaned = String(value || "")
      .replace(/[“”"「」《》【】]/g, "")
      .replace(/[^\p{L}\p{N} ·&\-]/gu, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 22);
    return cleaned.length >= 2 ? cleaned : fallback || "";
  }

  function formatBytes(bytes) {
    if (bytes < 1024) return bytes + " B";
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + " KB";
    return (bytes / 1024 / 1024).toFixed(1) + " MB";
  }

  function showToast(text) {
    miniToast.textContent = text;
    miniToast.hidden = false;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { miniToast.hidden = true; }, 2800);
  }

  /* ───────────── Optional browser-side AI (BYOK, never leaves this tab) ───────────── */

  var AI_PRESETS = {
    openai: { label: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4.1-mini" },
    deepseek: { label: "DeepSeek", baseUrl: "https://api.deepseek.com", model: "deepseek-chat" },
    openrouter: { label: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "openai/gpt-4o-mini" },
    custom: { label: "自定义", baseUrl: "", model: "" },
  };
  var aiPreset = "openai";

  function hasAI() {
    return Boolean(aiConfig && aiConfig.apiKey && aiConfig.baseUrl && aiConfig.model);
  }

  function loadAIConfig() {
    try {
      var raw = window.sessionStorage.getItem(AI_CONFIG_KEY);
      if (!raw) return;
      var parsed = JSON.parse(raw);
      if (!parsed || typeof parsed.baseUrl !== "string" || typeof parsed.model !== "string" || typeof parsed.apiKey !== "string") return;
      if (!parsed.baseUrl.trim() || !parsed.model.trim() || !parsed.apiKey.trim()) return;
      var maxTokens = Number(parsed.maxTokens) || 16000;
      aiConfig = {
        baseUrl: parsed.baseUrl.trim().replace(/\/+$/, ""),
        model: parsed.model.trim(),
        apiKey: parsed.apiKey.trim(),
        maxTokens: Math.min(Math.max(maxTokens, 1024), 32000),
        preset: parsed.preset || "custom",
      };
      aiPreset = aiConfig.preset;
    } catch (e) {
      aiConfig = null;
    }
  }

  function persistAIConfig() {
    try {
      if (aiConfig) window.sessionStorage.setItem(AI_CONFIG_KEY, JSON.stringify(aiConfig));
      else window.sessionStorage.removeItem(AI_CONFIG_KEY);
    } catch (e) {}
  }

  function refreshEngineUI() {
    var connected = hasAI();
    aiToggle.classList.toggle("is-ai", connected);
    aiToggleLabel.textContent = connected ? "AI 已连接" : "演示引擎";
    aiToggle.title = connected
      ? "真实 AI 已连接（" + aiConfig.model + "）· 点击管理"
      : "当前是演示引擎 · 点击接入你自己的真实 AI";
    heroEngineNote.classList.toggle("is-ai", connected);
    heroEngineText.textContent = connected
      ? "真实 AI 已就绪 · " + aiConfig.model + " · 点击管理"
      : "当前由演示引擎驱动 · 接入真实 AI →";
    composerHintText.textContent = connected
      ? "真实 AI 已就绪：描述任意应用，Enter 生成"
      : "选一个模板，或者直接写下想法";
    if (agentSub) {
      agentSub.textContent = connected
        ? current && current.engine === "ai"
          ? "AI 生成 · " + aiConfig.model
          : "真实 AI 已就绪 · 新生成与修改将使用模型"
        : current && current.engine === "ai"
          ? "AI 生成的应用 · 重新连接模型后可继续修改"
          : "演示引擎 · 浏览器本地运行";
    }
    if (suggestRow) renderSuggestions();
    if (followupEl) setChatBusy(busy);
  }

  function showDialogError(message) {
    aiDialogError.textContent = message;
    aiDialogError.hidden = !message;
  }

  function markPreset(name) {
    aiPreset = AI_PRESETS[name] ? name : "custom";
    $$("[data-ai-preset]").forEach(function (button) {
      button.classList.toggle("is-active", button.getAttribute("data-ai-preset") === aiPreset);
    });
  }

  function openAIDialog() {
    showDialogError("");
    var preset = aiPreset && AI_PRESETS[aiPreset] ? aiPreset : "openai";
    if (aiConfig) {
      aiBaseUrl.value = aiConfig.baseUrl;
      aiModel.value = aiConfig.model;
      aiKey.value = aiConfig.apiKey;
      aiMaxTokens.value = String(aiConfig.maxTokens || 16000);
      markPreset(aiConfig.preset || "custom");
    } else {
      var selected = AI_PRESETS[preset] || AI_PRESETS.openai;
      aiBaseUrl.value = selected.baseUrl;
      aiModel.value = selected.model;
      aiKey.value = "";
      aiMaxTokens.value = "16000";
      markPreset(preset);
    }
    aiDisconnect.hidden = !hasAI();
    if (typeof aiDialog.showModal === "function") {
      if (!aiDialog.open) aiDialog.showModal();
    } else {
      aiDialog.setAttribute("open", "");
    }
  }

  function closeAIDialog() {
    showDialogError("");
    if (aiDialog.open) aiDialog.close();
    else aiDialog.removeAttribute("open");
  }

  function validateAIConfig(baseUrl, model, key, maxTokens) {
    if (!/^https?:\/\//i.test(baseUrl)) return "请填写以 https:// 开头的 API Base URL。";
    if (/^http:\/\//i.test(baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/i.test(baseUrl)) {
      return "除 localhost 调试外，请使用 HTTPS 地址，避免明文传输密钥。";
    }
    if (!model) return "请填写模型名称。";
    if (!key) return "请填写 API Key。";
    if (!Number.isFinite(maxTokens) || maxTokens < 1024 || maxTokens > 32000) return "最大输出 tokens 需在 1024–32000 之间。";
    return "";
  }

  /* ───────────── Template picking, naming and colors (mirrors lib/demo.ts) ───────────── */

  var MATCHERS = [
    { id: "cafe", pattern: /咖啡|奶茶|饮品|烘焙|甜品|餐[厅馆饮]|点单|点餐|菜单|外卖|商城|商店|电商|商品|购物|下单|shop|cafe|coffee|menu|restaurant|order|store/i },
    { id: "event", pattern: /活动|报名|票种|售票|门票|入场|讲座|聚会|沙龙|峰会|event|ticket|register|conference/i },
    { id: "habit", pattern: /习惯|打卡|坚持|养成|自律|habit|streak|routine/i },
    { id: "budget", pattern: /记账|账本|开销|支出|收入|预算|账单|财务|理财|expense|budget|finance/i },
    { id: "crm", pattern: /CRM|crm|客户|线索|销售|商机|管道|跟进|lead|deal|pipeline|kanban/i },
    { id: "focus", pattern: /番茄|专注|计时|待办|任务|todo|task|pomodoro|清单|效率/i },
    { id: "studio", pattern: /作品集|工作室|设计公司|创意机构|品牌官网|个人主页|官网|落地页|展示页|landing|portfolio|studio|agency/i },
  ];

  function chooseTemplate(input) {
    for (var i = 0; i < MATCHERS.length; i += 1) {
      if (MATCHERS[i].pattern.test(input)) return byId[MATCHERS[i].id];
    }
    if (/网站|网页|页面|主页|品牌|展示|介绍|web|site|page/i.test(input)) return byId.studio;
    return byId.focus;
  }

  function findPalette(input) {
    var normalized = String(input || "").toLowerCase();
    var tests = [
      ["cobalt", /海盐蓝|海洋蓝|蓝色|蓝调|钴蓝|blue|cobalt|ocean/],
      ["rose", /山茶粉|玫瑰|粉色|玫红|莓果|rose|pink|berry/],
      ["plum", /暮光紫|紫色|紫调|plum|purple|violet/],
      ["olive", /橄榄绿|橄榄|olon|olive/],
      ["graphite", /墨黑|石墨黑|纯黑|黑色|石墨|graphite|black/],
      ["forest", /森林绿|绿色|森系|绿色系|forest|green/],
    ];
    for (var i = 0; i < tests.length; i += 1) {
      if (tests[i][1].test(normalized)) return paletteById[tests[i][0]] || null;
    }
    return null;
  }

  function extractRequestedName(input) {
    var patterns = [
      /(?:改名|更名|改叫|换名|重新命名)\s*(?:为|成|叫)?\s*[「“"'《]?([^」”"'《》，。,.!?\n的]{2,20})/,
      /(?:名字|名称|品牌名|店名|应用名|产品名|项目名)\s*(?:改|换|重设|设)?\s*(?:为|成|叫|是|[:：])?\s*[「“"'《]?([^」”"'《》，。,.!?\n的]{2,20})/,
      /名为\s*[「“"'《]?([^」”"'《》，。,.!?\n的]{2,20})/,
      /叫做\s*[「“"'《]?([^」”"'《》，。,.!?\n的]{2,20})/,
      /叫\s*[「“"'《]([^」”"'《》，。,.!?\n]{2,20})[」”"'《]/,
      /叫\s*([^」”"'《》，。,.!?\n的]{2,16})/,
    ];
    for (var i = 0; i < patterns.length; i += 1) {
      var match = input.match(patterns[i]);
      if (!match) continue;
      var candidate = match[1].replace(/^[为叫做成是：:\s]+/, "").replace(/[」”"'《\s]+$/g, "").trim();
      var cleaned = sanitizeAppName(candidate, "");
      if (cleaned) return cleaned;
    }
    return null;
  }

  function themeOverride(paletteId) {
    var p = paletteById[paletteId];
    if (!p) return "";
    return '<style id="forma-theme-override">:root{--brand:' + p.brand + ';--brand-ink:' + p.brandInk + ';--accent:' + p.accent + ';--accent-ink:' + p.accentInk + ';}</style>';
  }

  function renderTemplate(template, name, paletteId) {
    return template.html
      .replace(/\{\{APP_NAME\}\}/g, escapeHtml(name))
      .replace(/\{\{THEME_CSS\}\}/g, themeOverride(paletteId));
  }

  /* ───────────── Sandbox storage bridge ───────────── */

  var BRIDGE_JS = [
    '(function(){',
    '  "use strict";',
    '  var boot = window.__FORMA_DEMO_BOOT__ || { data: {} };',
    '  var hasOwn = Object.prototype.hasOwnProperty;',
    '  var memory = {};',
    '  var input = boot.data || {};',
    '  if (input && typeof input === "object") {',
    '    Object.keys(input).forEach(function (k) { try { memory[String(k)] = String(input[k]); } catch (e) {} });',
    '  }',
    '  var flushTimer = null;',
    '  function snapshot(){ var out = {}; Object.keys(memory).forEach(function(k){ out[k] = memory[k]; }); return out; }',
    '  function deliver(){ try { if (window.parent && window.parent !== window) { window.parent.postMessage({ source: "forma-demo-preview", type: "storage", data: snapshot() }, "*"); } } catch (e) {} }',
    '  function schedule(){ if (flushTimer) return; flushTimer = setTimeout(function(){ flushTimer = null; deliver(); }, 40); }',
    '  var api = {};',
    '  Object.defineProperty(api, "length", { enumerable: false, get: function(){ return Object.keys(memory).length; } });',
    '  api.getItem = function(k){ k = String(k); return hasOwn.call(memory, k) ? memory[k] : null; };',
    '  api.setItem = function(k, v){ memory[String(k)] = String(v); schedule(); };',
    '  api.removeItem = function(k){ delete memory[String(k)]; schedule(); };',
    '  api.clear = function(){ memory = {}; schedule(); };',
    '  api.key = function(i){ var keys = Object.keys(memory); i = Number(i); return i >= 0 && i < keys.length ? keys[i] : null; };',
    '  var proxy = new Proxy(api, {',
    '    get: function(target, prop){ if (prop === Symbol.toStringTag) return "Storage"; if (typeof prop === "string" && hasOwn.call(target, prop)) return target[prop]; if (typeof prop === "string" && hasOwn.call(memory, prop)) return memory[prop]; return undefined; },',
    '    set: function(target, prop, value){ if (typeof prop === "string" && hasOwn.call(target, prop) && typeof target[prop] === "function") return true; memory[String(prop)] = String(value); schedule(); return true; },',
    '    deleteProperty: function(target, prop){ delete memory[String(prop)]; schedule(); return true; },',
    '    ownKeys: function(){ return Object.keys(memory); },',
    '    getOwnPropertyDescriptor: function(target, prop){ if (typeof prop === "string" && hasOwn.call(memory, prop)) return { value: memory[prop], writable: true, enumerable: true, configurable: true }; return Object.getOwnPropertyDescriptor(target, prop); }',
    '  });',
    '  try { Object.defineProperty(window, "localStorage", { configurable: true, enumerable: true, get: function(){ return proxy; } }); } catch (e) { try { window.localStorage = proxy; } catch (e2) {} }',
    '  window.addEventListener("pagehide", deliver);',
    '  window.addEventListener("message", function(e){ if (e.source === window.parent && e.data && e.data.source === "forma-demo-host" && e.data.type === "snapshot-request") deliver(); });',
    '})();',
  ].join("\n");

  function safeJsonForScript(value) {
    return JSON.stringify(value)
      .replace(/</g, "\\u003c")
      .replace(/>/g, "\\u003e")
      .replace(/&/g, "\\u0026")
      .replace(/\u2028/g, "\\u2028")
      .replace(/\u2029/g, "\\u2029");
  }

  function buildPreviewDocument(code, data) {
    var clean = String(code).replace(
      /<meta\b[^>]*http-equiv\s*=\s*(?:"Content-Security-Policy"|'Content-Security-Policy'|Content-Security-Policy)[^>]*>/gi,
      ""
    );
    var csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline' https:; img-src https: http: data: blob:; font-src https: data:; media-src https: data: blob:; connect-src 'none'; frame-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'";
    var injected =
      '<meta http-equiv="Content-Security-Policy" content="' + csp + '" data-forma-csp="true">' +
      '<script data-forma-boot="true">window.__FORMA_DEMO_BOOT__=' + safeJsonForScript({ data: data || {} }) + ';</scr' + 'ipt>' +
      '<script data-forma-bridge="true">' + BRIDGE_JS + '</scr' + 'ipt>';
    var head = clean.match(/<head(?:\s[^>]*)?>/i);
    if (head && typeof head.index === "number") {
      var at = head.index + head[0].length;
      return clean.slice(0, at) + injected + clean.slice(at);
    }
    var html = clean.match(/<html(?:\s[^>]*)?>/i);
    if (html && typeof html.index === "number") {
      var hat = html.index + html[0].length;
      return clean.slice(0, hat) + "<head>" + injected + "</head>" + clean.slice(hat);
    }
    return "<!doctype html><html><head>" + injected + "</head><body>" + clean + "</body></html>";
  }

  function cleanData(input) {
    if (!input || typeof input !== "object" || Array.isArray(input)) return null;
    var entries = Object.keys(input).map(function (key) { return [key, input[key]]; });
    if (entries.length > 120) return null;
    var out = {};
    var total = 0;
    for (var i = 0; i < entries.length; i += 1) {
      var key = entries[i][0];
      var value = entries[i][1];
      if (typeof value !== "string" || key.length > 240 || value.length > 150 * 1024) return null;
      total += key.length + value.length;
      if (total > 512 * 1024) return null;
      out[key] = value;
    }
    return out;
  }

  /* ───────────── Workspace persistence (browser local only) ───────────── */

  function saveWorkspace() {
    if (!current || !current.code) return;
    try {
      window.localStorage.setItem(WORKSPACE_KEY, JSON.stringify({
        v: 2,
        engine: current.engine || "demo",
        templateId: current.templateId || null,
        icon: current.icon || null,
        name: current.name,
        palette: current.palette,
        prompt: current.prompt,
        messages: current.messages,
        data: current.data,
        code: current.code,
      }));
    } catch (e) {}
    pulseSaved();
  }

  function pulseSaved() {
    if (!savePill) return;
    savePill.classList.add("is-saving");
    var label = $("span", savePill);
    if (label) label.textContent = "正在保存…";
    if (savedPillTimer) clearTimeout(savedPillTimer);
    savedPillTimer = setTimeout(function () {
      savePill.classList.remove("is-saving");
      if (label) label.textContent = "已保存到浏览器";
    }, 260);
  }

  function resetPill() {
    if (savedPillTimer) clearTimeout(savedPillTimer);
    savePill.classList.remove("is-saving");
    var label = $("span", savePill);
    if (label) label.textContent = "已保存到浏览器";
  }

  function loadWorkspace() {
    try {
      var raw = window.localStorage.getItem(WORKSPACE_KEY);
      if (!raw) return null;
      var parsed = JSON.parse(raw);
      if (!parsed || !parsed.v) return null;
      var template = parsed.templateId ? byId[parsed.templateId] : null;
      var hasStoredCode = typeof parsed.code === "string" && parsed.code.length > 200 && parsed.code.length < 220000 && /<html[\s>]/i.test(parsed.code);
      if (!template && !hasStoredCode) return null;
      var engine = parsed.engine === "ai" || !template ? "ai" : "demo";
      var fallbackName = template ? template.appName : "AI 应用";
      var name = sanitizeAppName(parsed.name, fallbackName) || fallbackName;
      var paletteId = paletteById[parsed.palette] ? parsed.palette : "original";
      var prompt = typeof parsed.prompt === "string" ? parsed.prompt.slice(0, 2000) : template ? template.prompt : "";
      var messages = Array.isArray(parsed.messages)
        ? parsed.messages.filter(function (m) { return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"; }).slice(-40).map(function (m) {
            return { role: m.role, content: m.content.slice(0, 1800), features: Array.isArray(m.features) ? m.features.slice(0, 6) : undefined, hint: Boolean(m.hint) };
          })
        : [];
      if (!messages.length) {
        messages = [
          { role: "user", content: prompt },
          { role: "assistant", content: "已经为「" + name + "」搭好第一版。你可以在右侧直接体验，所有操作都会保存在这个浏览器里。", features: template ? template.features.slice() : ["真实交互", "浏览器本地保存", "可继续对话修改"] },
        ];
      }
      var code = hasStoredCode ? parsed.code : renderTemplate(template, name, paletteId);
      return {
        engine: engine,
        templateId: template ? template.id : null,
        icon: template ? template.icon : (typeof parsed.icon === "string" && parsed.icon ? parsed.icon.slice(0, 8) : "✦"),
        name: name,
        palette: paletteId,
        prompt: prompt,
        messages: messages,
        data: cleanData(parsed.data) || {},
        code: code,
      };
    } catch (e) {
      return null;
    }
  }

  function clearWorkspace() {
    try { window.localStorage.removeItem(WORKSPACE_KEY); } catch (e) {}
  }

  /* ───────────── Rendering ───────────── */

  function renderTemplates() {
    var cards = DATA.templates.map(function (t, index) {
      return (
        '<article class="tcard" style="--c1:' + t.swatches[0] + ';--c2:' + t.swatches[1] + ';--c3:' + t.swatches[2] + '">' +
          '<div class="tcover">' +
            '<span class="tindex">0' + (index + 1) + '</span>' +
            '<span class="tcat">' + escapeHtml(t.category) + '</span>' +
            '<div class="tart">' +
              '<span class="tdisc"></span>' +
              '<span class="ticon">' + escapeHtml(t.icon) + '</span>' +
              '<span class="theadline">' + escapeHtml(t.headline) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="tbody">' +
            '<div class="ttitle"><h3>' + escapeHtml(t.name) + '</h3><span class="tarrow" aria-hidden="true">↗</span></div>' +
            '<p>' + escapeHtml(t.blurb) + '</p>' +
            '<button class="tuse" type="button" data-use-template="' + t.id + '"><span>用这个灵感</span><span aria-hidden="true">→</span></button>' +
          '</div>' +
        '</article>'
      );
    }).join("");
    cards +=
      '<article class="tcard tcard-cta">' +
        '<span class="tcta-kicker">YOUR OWN IDEA</span>' +
        '<h3>没找到想要的？<br>那就直接写下来。</h3>' +
        '<p>默认提供 7 个可操作的应用起点；点右上角「演示引擎」填入自己的 Key，就能根据任意描述生成全新应用。</p>' +
        '<a class="tcta-link" href="#hero-composer" data-focus-prompt><span>回到输入框</span><span aria-hidden="true">↗</span></a>' +
      '</article>';
    templateGrid.innerHTML = cards;
  }

  function renderSuggestions() {
    var ideas = hasAI()
      ? ["让界面更活泼一点", "增加搜索或筛选功能", "优化手机端体验"]
      : ["把主色换成海盐蓝", "改名为「山茶小馆」", "换成森林绿"];
    var canFollow = Boolean(current && current.code) && !(current.engine === "ai" && !hasAI());
    suggestRow.innerHTML = ideas.map(function (idea) {
      return '<button type="button" data-idea="' + escapeHtml(idea) + '">' + escapeHtml(idea) + '</button>';
    }).join("");
    $$("#suggestRow button").forEach(function (button) { button.disabled = busy || !canFollow; });
  }

  function scrollToComposer() {
    var block = $("#hero-composer");
    block.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "center" });
    setTimeout(function () {
      promptEl.focus({ preventScroll: true });
      autoGrow(promptEl, 240);
    }, reducedMotion() ? 30 : 420);
  }

  function autoGrow(el, max) {
    if (!el) return;
    el.style.height = "auto";
    el.style.height = Math.min(Math.max(el.scrollHeight, 42), max) + "px";
  }

  function setComposerBusy(isBusy) {
    generateBtn.disabled = isBusy;
    generateLabel.textContent = isBusy ? "正在搭建…" : "开始生成";
  }

  function setChatBusy(isBusy) {
    var canFollow = Boolean(current && current.code) && !(current.engine === "ai" && !hasAI());
    followupEl.disabled = isBusy || !canFollow;
    sendBtn.disabled = isBusy || !canFollow || followupEl.value.trim().length < 2;
    newBtn.disabled = isBusy;
    $$("#suggestRow button").forEach(function (button) { button.disabled = isBusy || !canFollow; });
  }

  function updateStudioHeader() {
    if (!current) return;
    var t = current.templateId ? byId[current.templateId] : null;
    studioName.textContent = current.name;
    studioIcon.textContent = current.icon || (t ? t.icon : "✦");
    document.title = current.name + " · Forma 在线试玩";
  }

  function agentNode(message) {
    var wrap = document.createElement("div");
    wrap.className = "msg msg-agent";
    var avatar = document.createElement("span");
    avatar.className = "agent-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "✦";
    var body = document.createElement("div");
    body.className = "agent-body";
    var label = document.createElement("div");
    label.className = "agent-label";
    var who = document.createElement("b");
    who.textContent = "Forma";
    var now = document.createElement("span");
    now.textContent = "刚刚";
    label.appendChild(who);
    label.appendChild(now);
    var text = document.createElement("p");
    text.className = "agent-text" + (message.hint ? " is-hint" : "");
    text.textContent = message.content;
    body.appendChild(label);
    body.appendChild(text);
    if (Array.isArray(message.features) && message.features.length) {
      var ul = document.createElement("ul");
      ul.className = "agent-features";
      message.features.forEach(function (feature) {
        var li = document.createElement("li");
        li.textContent = feature;
        ul.appendChild(li);
      });
      body.appendChild(ul);
    }
    wrap.appendChild(avatar);
    wrap.appendChild(body);
    return wrap;
  }

  function generationNode(kind) {
    var wrap = document.createElement("div");
    wrap.className = "msg msg-agent";
    var avatar = document.createElement("span");
    avatar.className = "agent-avatar";
    avatar.setAttribute("aria-hidden", "true");
    avatar.textContent = "✦";
    var body = document.createElement("div");
    body.className = "agent-body";
    var card = document.createElement("div");
    card.className = "generation-card";
    card.setAttribute("aria-live", "polite");
    if (kind === "initial") {
      var small = document.createElement("small");
      small.textContent = busyIsAI ? "AI · BUILDING FIRST DRAFT" : "BUILDING FIRST DRAFT";
      var title = document.createElement("h3");
      title.textContent = busyIsAI ? "真实 AI 正在搭建第一版" : "正在把想法变成第一版";
      var ol = document.createElement("ol");
      ol.className = "gen-steps";
      STAGES.forEach(function (stage, index) {
        var li = document.createElement("li");
        li.className = "gen-step " + (index < busyStep ? "done" : index === busyStep ? "active" : "");
        var marker = document.createElement("i");
        marker.textContent = index < busyStep ? "✓" : index === busyStep ? "•" : "";
        li.appendChild(marker);
        li.appendChild(document.createTextNode(stage.label));
        ol.appendChild(li);
      });
      var detail = document.createElement("div");
      detail.className = "gen-detail";
      detail.textContent = busyDetail || STAGES[Math.min(busyStep, STAGES.length - 1)].detail;
      card.appendChild(small);
      card.appendChild(title);
      card.appendChild(ol);
      card.appendChild(detail);
    } else {
      var small2 = document.createElement("small");
      small2.textContent = busyIsAI ? "AI · REVISING APP" : "REVISING LOCAL PREVIEW";
      var title2 = document.createElement("h3");
      title2.textContent = busyIsAI ? "真实 AI 正在修改这个应用" : "正在把这轮修改写进应用";
      var detail2 = document.createElement("div");
      detail2.className = "gen-detail";
      detail2.textContent = busyDetail || "正在更新名称与主题，并保留现有应用数据…";
      card.appendChild(small2);
      card.appendChild(title2);
      card.appendChild(detail2);
    }
    body.appendChild(card);
    wrap.appendChild(avatar);
    wrap.appendChild(body);
    return wrap;
  }

  function renderChat() {
    chatScroll.innerHTML = "";
    var day = document.createElement("div");
    day.className = "chat-day";
    day.textContent = "项目对话";
    chatScroll.appendChild(day);
    if (!current) return;
    current.messages.forEach(function (message) {
      if (message.role === "user") {
        var row = document.createElement("div");
        row.className = "msg msg-user";
        var bubble = document.createElement("div");
        bubble.className = "user-bubble";
        bubble.textContent = message.content;
        row.appendChild(bubble);
        chatScroll.appendChild(row);
      } else {
        chatScroll.appendChild(agentNode(message));
      }
    });
    if (busyKind) chatScroll.appendChild(generationNode(busyKind));
    window.requestAnimationFrame(function () {
      chatScroll.scrollTop = chatScroll.scrollHeight;
    });
  }

  function updateSkeleton(kind, step, detail) {
    if (kind === "initial") {
      stageTitle.textContent = busyIsAI ? "真实 AI 正在搭建第一版" : "正在搭建第一版";
      stageDetail.textContent = detail || STAGES[Math.min(step, STAGES.length - 1)].detail;
    } else {
      stageTitle.textContent = busyIsAI ? "真实 AI 正在修改应用" : "正在更新应用";
      stageDetail.textContent = detail || "正在写入名称与主题，并保留现有数据…";
    }
  }

  function showSkeleton(kind) {
    skeleton.hidden = false;
    stageWrap.hidden = true;
    previewError.hidden = true;
    updateSkeleton(kind, 0);
  }

  function mountPreview() {
    if (!current || !current.code) return;
    skeleton.hidden = true;
    previewError.hidden = true;
    stageWrap.hidden = false;
    // Reading layout before navigation makes sure a reused srcdoc iframe is
    // laid out at its real size after being hidden behind the skeleton.
    // Without this, Chromium can keep the new document at a 0×0 layout box
    // (blank preview) after an AI edit.
    previewFrame.getBoundingClientRect();
    var code = current.code;
    var data = current.data;
    window.requestAnimationFrame(function () {
      if (!current || current.code !== code) return;
      previewFrame.srcdoc = buildPreviewDocument(code, data);
    });
  }

  function showPreviewError(message) {
    skeleton.hidden = true;
    stageWrap.hidden = true;
    previewError.hidden = false;
    previewErrorText.textContent = message || "模型调用没有成功，请查看左侧对话中的提示。";
  }

  function lineCount(code) {
    return code ? code.split("\n").length : 0;
  }

  function updateCodePanel() {
    if (!current || !current.code) return;
    codeView.textContent = current.code;
    codeStats.textContent = lineCount(current.code).toLocaleString("zh-CN") + " 行 · " + formatBytes(new Blob([current.code]).size);
  }

  function updateDataPanel() {
    if (!current) return;
    var data = current.data || {};
    var keys = Object.keys(data);
    var bytes = new Blob([JSON.stringify(data)]).size;
    dataKeys.textContent = String(keys.length);
    dataSize.textContent = formatBytes(bytes);
    dataView.textContent = keys.length ? JSON.stringify(data, null, 2) : "还没有数据。切到「预览」，在应用里点一下或填一条记录，再回来看看。";
    clearDataBtn.disabled = keys.length === 0;
  }

  function setTab(tab) {
    activeTab = tab;
    $$(".tab").forEach(function (button) {
      var on = button.getAttribute("data-tab") === tab;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-selected", on ? "true" : "false");
    });
    $$(".work-panel").forEach(function (panel) {
      panel.hidden = panel.getAttribute("data-panel") !== tab;
    });
    if (!current) return;
    if (tab === "code") updateCodePanel();
    if (tab === "data") updateDataPanel();
  }

  function setView(view) {
    viewMode = view;
    appStage.classList.remove("view-desktop", "view-tablet", "view-mobile");
    appStage.classList.add("view-" + view);
    $$(".view-switch button").forEach(function (button) {
      var on = button.getAttribute("data-view") === view;
      button.classList.toggle("is-active", on);
      button.setAttribute("aria-pressed", on ? "true" : "false");
    });
  }

  function openStudio(scroll) {
    studio.hidden = false;
    studioNav.hidden = false;
    if (scroll) {
      setTimeout(function () {
        studio.scrollIntoView({ behavior: reducedMotion() ? "auto" : "smooth", block: "start" });
      }, 40);
    }
  }

  function closeStudio() {
    studio.hidden = true;
    studioNav.hidden = true;
  }

  function scrollChatBottom() {
    window.requestAnimationFrame(function () { chatScroll.scrollTop = chatScroll.scrollHeight; });
  }

  /* ───────────── Browser-side BYOK AI pipeline (plan → code → validate → repair) ───────────── */

  var AI_DESIGN_SYSTEM = `You are the product engineer inside Forma, an AI app studio. You build complete, polished, genuinely usable web apps as ONE self-contained HTML document.

Hard requirements for every output:
1. Output ONLY the complete HTML document. No markdown fences, no prose before or after. Start with <!doctype html> and end with </html>. Use Chinese for the UI unless the user clearly requests another language.
2. Everything must be inline: CSS in <style>, JavaScript in <script>, visuals with inline SVG / CSS / Unicode / safe data URIs. No external scripts, stylesheets, frameworks, fonts or remote dependencies. Do not call fetch, XMLHttpRequest, WebSocket, EventSource, navigator.sendBeacon, dynamic import(), or any network API. The preview uses a strict Content-Security-Policy.
3. Persist all user-created data with localStorage (single JSON key, e.g. "forma:app:v1"): load with try/catch and defaults; save on every mutation. Never use window.parent, postMessage, cookies, IndexedDB or server code. Never navigate away; use in-page state and overlays.
4. Build a real product, not a landing-page mock or feature list. Implement the core workflow end-to-end with meaningful interactions, sensible empty states, visible feedback and persistence across reloads. No dead buttons or placeholder links.
5. Make it beautiful and intentional: a distinct visual direction that fits the brief, clear typography (system Chinese fonts), generous spacing, strong contrast, restrained color and purposeful motion. Avoid generic purple gradients, default bootstrap look and emoji overload.
6. Responsive from 360px to 1440px with no horizontal overflow. Use semantic HTML, real buttons/labels/inputs, visible focus states, keyboard support and accessible names. Escape user-entered text before inserting it into innerHTML. Use an inline toast or status region, never alert/confirm/prompt.
7. Include realistic default content so the first view is compelling. Do not include any "AI generated", "demo", "template" or meta commentary inside the app.
8. Return the complete document every time, even for small edits. Use classic inline scripts (no imports or top-level await).`;

  var AI_PLAN_SYSTEM = 'You are a senior product manager planning a small web app. Return strict JSON only, no markdown. The JSON schema is: {"name": string (2-20 chars, a concrete app/brand name), "description": string (<=60 Chinese chars), "icon": string (one emoji or simple symbol), "summary": string (one or two Chinese sentences describing what was built and the key thing to try), "features": string[] (3-5 very short Chinese feature names)}. Do not wrap the JSON in a code fence.';

  function truncateText(value, max) {
    var text = String(value || "").replace(/\s+/g, " ").trim();
    return text.length > max ? text.slice(0, max - 1) + "…" : text;
  }

  function stripCodeFences(input) {
    var value = String(input || "").trim();
    var fenced = value.match(/^```(?:html|HTML)?\s*([\s\S]*?)\s*```$/);
    if (fenced) value = fenced[1].trim();
    var start = value.search(/<!doctype\s+html|<html[\s>]/i);
    if (start > 0) value = value.slice(start);
    var closing = value.toLowerCase().lastIndexOf("</html>");
    if (closing !== -1) value = value.slice(0, closing + 7);
    return value.trim();
  }

  function validateGeneratedHtml(html) {
    var problems = [];
    if (html.length < 700) problems.push("文档过短，可能没有生成完整应用");
    if (html.length > 150000) problems.push("文档超过 150 KB，请在保持功能的前提下去掉冗余代码");
    if (!/<!doctype\s+html/i.test(html)) problems.push("缺少 <!doctype html>");
    if (!/<html[\s>]/i.test(html) || !/<\/html>\s*$/i.test(html)) problems.push("缺少完整的 <html>…</html> 结构");
    if (!/<head[\s>]/i.test(html) || !/<body[\s>]/i.test(html)) problems.push("缺少 <head> 或 <body>");
    if (!/<script[\s>]/i.test(html)) problems.push("没有内联 JavaScript，应用不可交互");
    if (!/localStorage\s*\.\s*(getItem|setItem)/.test(html)) problems.push("没有使用 localStorage 持久化数据");
    if (/<script[^>]+\bsrc\s*=/i.test(html)) problems.push("禁止外部脚本，请把所有 JavaScript 内联");
    if (/<link[^>]+rel\s*=\s*["']?stylesheet/i.test(html)) problems.push("禁止外部样式表，请把 CSS 内联");
    if (/@import\s+(?:url\()?["']?https?:/i.test(html)) problems.push("CSS 中禁止远程 @import");
    var forbidden = [[/\bfetch\s*\(/, "fetch"], [/\bXMLHttpRequest\b/, "XMLHttpRequest"], [/\bnew\s+WebSocket\b/, "WebSocket"], [/\bEventSource\b/, "EventSource"], [/\bsendBeacon\s*\(/, "sendBeacon"], [/\bimport\s*\(/, "dynamic import()"]];
    forbidden.forEach(function (pair) { if (pair[0].test(html)) problems.push("禁止网络请求：" + pair[1]); });
    if (/\bwindow\.(parent|top)\b/.test(html) || /\bparent\.postMessage\b/.test(html)) problems.push("不要访问 window.parent 或调用 postMessage，存储同步由平台处理");
    var scripts = [];
    var regex = /<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi;
    var match;
    while ((match = regex.exec(html)) !== null) {
      var openTag = match[0].slice(0, match[0].indexOf(">") + 1);
      var typeMatch = openTag.match(/\btype\s*=\s*["']?([^"'\s>]+)/i);
      var type = typeMatch ? typeMatch[1].toLowerCase() : "";
      if (type && type !== "text/javascript" && type !== "application/javascript" && type !== "module") continue;
      if (match[1].trim()) scripts.push(match[1]);
    }
    if (!scripts.length) problems.push("没有可执行的内联脚本");
    scripts.forEach(function (script, index) {
      try {
        // Compile only; nothing from the generated document executes here.
        new Function(script);
      } catch (error) {
        problems.push("第 " + (index + 1) + " 段内联脚本存在语法错误：" + truncateText(error.message || "未知语法错误", 140));
      }
    });
    return problems;
  }

  function aiEndpoint() {
    var base = String(aiConfig.baseUrl || "").replace(/\/+$/, "");
    return /\/chat\/completions$/i.test(base) ? base : base + "/chat/completions";
  }

  function aiHttpError(status, detail) {
    if (status === 401 || status === 403) return "模型服务鉴权失败，请检查 API Key 是否正确、是否有权访问该模型。";
    if (status === 404) return "模型或接口地址不可用，请检查 API Base URL 与模型名是否匹配。";
    if (status === 429) return "模型服务当前繁忙或触发了频率限制，请稍后重试。";
    return "模型服务返回错误（HTTP " + status + "）" + (detail ? "：" + truncateText(String(detail).replace(/<[^>]+>/g, " "), 200) : "");
  }

  function extractModelContent(payload) {
    var choice = payload && payload.choices && payload.choices[0];
    var message = choice && choice.message;
    if (message && typeof message.content === "string") return message.content;
    if (message && Array.isArray(message.content)) {
      return message.content.map(function (part) { return part && typeof part.text === "string" ? part.text : ""; }).join("");
    }
    if (choice && typeof choice.text === "string") return choice.text;
    return "";
  }

  async function aiCompletion(messages, options) {
    if (!hasAI()) throw new Error("还没有配置真实 AI。");
    var opts = options || {};
    var maxTokens = opts.maxTokens || aiConfig.maxTokens || 16000;
    var timeoutMs = opts.timeoutMs || 240000;
    var body = { model: aiConfig.model, messages: messages, max_tokens: maxTokens };
    var temperature = opts.temperature === undefined ? 0.55 : opts.temperature;
    if (temperature !== null && temperature !== undefined) body.temperature = temperature;
    var url = aiEndpoint();

    async function send(payload) {
      var controller = new AbortController();
      var timer = setTimeout(function () { controller.abort(); }, timeoutMs);
      try {
        var response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: "Bearer " + aiConfig.apiKey },
          body: JSON.stringify(payload),
          signal: controller.signal,
        });
        return { response: response, text: await response.text() };
      } finally {
        clearTimeout(timer);
      }
    }

    try {
      var result = await send(body);
      if (result.response.status === 400) {
        var detail = result.text || "";
        var changed = false;
        if (/temperature/i.test(detail) && /(unsupported|not supported|does not support)/i.test(detail)) {
          delete body.temperature;
          changed = true;
        } else if (/max_tokens/.test(detail) && /max_completion_tokens/.test(detail)) {
          delete body.max_tokens;
          body.max_completion_tokens = maxTokens;
          changed = true;
        }
        if (changed) result = await send(body);
      }
      if (!result.response.ok) throw new Error(aiHttpError(result.response.status, result.text));
      var payload;
      try { payload = JSON.parse(result.text); } catch (e) { throw new Error("模型服务返回了无法解析的响应，请稍后重试。"); }
      var content = extractModelContent(payload).trim();
      if (!content) throw new Error("模型没有返回内容，可能是响应被截断；请调大「最大输出 tokens」或换一个模型。");
      return content;
    } catch (error) {
      if (/模型服务|模型没有返回|还没有配置/.test(error.message || "")) throw error;
      if (error.name === "AbortError") throw new Error("模型响应超时（" + Math.round(timeoutMs / 1000) + " 秒），请稍后重试或换一个更快的模型。");
      throw new Error("无法连接模型服务。可能是网络问题，或该服务不允许浏览器跨域（CORS）；也可以改用完整全栈版。" + (error.message ? "（" + error.message + "）" : ""));
    }
  }

  function parseAIPlan(raw) {
    var text = String(raw || "").trim();
    var fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
    if (fenced) text = fenced[1];
    var start = text.indexOf("{");
    var end = text.lastIndexOf("}");
    if (start === -1 || end <= start) return null;
    try {
      var value = JSON.parse(text.slice(start, end + 1));
      var name = sanitizeAppName(value.name, "");
      if (!name) return null;
      var features = Array.isArray(value.features)
        ? value.features.filter(function (item) { return typeof item === "string"; }).map(function (item) { return truncateText(item, 26); }).filter(Boolean).slice(0, 5)
        : [];
      return {
        name: name,
        description: truncateText(value.description || "", 90) || "根据你的想法生成的交互应用",
        icon: typeof value.icon === "string" && value.icon.trim() ? Array.from(value.icon.trim()).slice(0, 2).join("") : "✦",
        summary: truncateText(value.summary || "", 220) || "第一版已经生成完毕，可以在右侧直接体验。所有操作都会保存在当前浏览器里。",
        features: features.length ? features : ["真实交互", "浏览器本地保存", "响应式布局"],
      };
    } catch (e) {
      return null;
    }
  }

  function fallbackAIPlan(input) {
    var requested = extractRequestedName(input);
    var first = String(input).split(/[，。,.!?\n]/)[0] || input;
    var cleaned = sanitizeAppName(first.replace(/^帮我做(?:一个|一款)|^做一个|^创建|^生成/g, ""), "");
    return {
      name: requested || cleaned || "AI 灵感应用",
      description: truncateText(input, 70),
      icon: "✦",
      summary: "第一版已经生成完毕，可以在右侧直接体验。所有操作都会保存在当前浏览器里。",
      features: ["真实交互", "浏览器本地保存", "响应式布局"],
    };
  }

  function aiPlanMessages(input) {
    return [
      { role: "system", content: AI_PLAN_SYSTEM },
      { role: "user", content: "用户想做：\n" + input + "\n\n请只输出规划 JSON。" },
    ];
  }

  function aiBuildMessages(input, plan) {
    return [
      { role: "system", content: AI_DESIGN_SYSTEM },
      { role: "user", content: "用户需求：\n" + input + "\n\n产品规划（供参考）：\n" + JSON.stringify(plan, null, 2) + "\n\n请现在构建这个完整应用。直接输出 HTML 文档。" },
    ];
  }

  function aiEditMessages(app, input) {
    return [
      { role: "system", content: AI_DESIGN_SYSTEM },
      { role: "user", content: "现有应用名为「" + app.name + "」，最初的需求是：\n" + app.prompt + "\n\n请在这个现有 HTML 的基础上按新要求修改。保持原有 localStorage 数据键和数据结构尽量兼容，保留未被要求改动的功能与设计质量。\n\n新要求：\n" + input + "\n\n请输出修改后的完整 HTML 文档。" },
      { role: "assistant", content: app.code },
      { role: "user", content: "请应用上面的修改，输出完整的最新 HTML 文档。" },
    ];
  }

  async function generateAICodeWithRepair(baseMessages, onStage) {
    var conversation = baseMessages.slice();
    var lastCode = "";
    var lastProblems = [];
    for (var attempt = 0; attempt < 3; attempt += 1) {
      if (attempt > 0) {
        onStage(2, attempt === 1 ? "发现需要修正的细节，AI 正在自动修复" : "再次检查并修正 AI 输出");
        conversation.push({ role: "assistant", content: lastCode });
        conversation.push({
          role: "user",
          content: "上面的 HTML 没通过静态检查：\n- " + lastProblems.join("\n- ") + "\n\n请修复全部问题后，重新输出完整、可运行的 HTML 文档。只输出文档本身，不要解释，不要使用 markdown 代码围栏。",
        });
      }
      var raw = await aiCompletion(conversation, {
        maxTokens: aiConfig.maxTokens || 16000,
        temperature: attempt === 0 ? 0.55 : 0.2,
        timeoutMs: 240000,
      });
      var code = stripCodeFences(raw);
      lastCode = code;
      onStage(3, attempt === 0 ? "正在检查脚本语法、依赖与持久化逻辑" : "正在复查修复后的完整应用");
      var problems = validateGeneratedHtml(code);
      if (!problems.length) return code;
      lastProblems = problems;
      if (attempt === 2) throw new Error("模型生成的 HTML 没有通过校验：" + lastProblems.join("；") + "。可以重试这次生成。");
    }
    throw new Error("模型生成的 HTML 没有通过校验，请重试。");
  }

  async function generateWithAI(input, onStage) {
    onStage(0, "正在请 " + aiConfig.model + " 理解你的需求…");
    var plan = null;
    var planRaw = await aiCompletion(aiPlanMessages(input), { maxTokens: 900, temperature: 0.35, timeoutMs: 60000 });
    plan = parseAIPlan(planRaw);
    if (!plan) plan = fallbackAIPlan(input);
    onStage(1, "AI 已规划「" + plan.name + "」的页面结构与数据模型");
    onStage(2, "正在由 " + aiConfig.model + " 编写界面、交互与持久化逻辑");
    var code = await generateAICodeWithRepair(aiBuildMessages(input, plan), onStage);
    return { name: plan.name, description: plan.description, icon: plan.icon, summary: plan.summary, features: plan.features, code: code };
  }

  /* ───────────── Generation and follow-up ───────────── */

  async function startGeneration(rawPrompt) {
    if (busy) return;
    var prompt = String(rawPrompt || "").replace(/\r\n/g, "\n").trim();
    composerError.hidden = true;
    if (prompt.length < 4) {
      composerError.textContent = "再多描述一点吧，至少写 4 个字。";
      composerError.hidden = false;
      promptEl.focus();
      return;
    }
    if (prompt.length > 2000) prompt = prompt.slice(0, 2000);

    if (hasAI()) {
      await startAIGeneration(prompt);
      return;
    }

    busyIsAI = false;
    var template = chooseTemplate(prompt);
    var name = extractRequestedName(prompt) || template.appName;
    name = sanitizeAppName(name, template.appName) || template.appName;
    var palette = findPalette(prompt);

    var myToken = ++token;
    busy = true;
    busyKind = "initial";
    busyStep = 0;
    busyDetail = STAGES[0].detail;
    current = {
      engine: "demo",
      templateId: template.id,
      icon: template.icon,
      name: name,
      palette: palette ? palette.id : "original",
      prompt: prompt,
      messages: [{ role: "user", content: prompt }],
      data: {},
      code: "",
    };
    clearWorkspace();
    setComposerBusy(true);
    setChatBusy(true);
    promptEl.disabled = true;
    setTab("preview");
    setView("desktop");
    updateStudioHeader();
    openStudio(true);
    renderChat();
    showSkeleton("initial");
    resetPill();

    for (var step = 0; step < STAGES.length; step += 1) {
      if (myToken !== token) return;
      busyStep = step;
      busyDetail = STAGES[step].detail;
      renderChat();
      updateSkeleton("initial", step);
      await sleep(step === STAGES.length - 1 ? 230 : 270);
    }
    if (myToken !== token) return;

    current.code = renderTemplate(template, name, palette ? palette.id : "original");
    current.messages.push({
      role: "assistant",
      content: "已经为「" + name + "」搭好第一版。我按你的描述把核心流程做成了可真实操作的应用，而不是静态样稿。你可以在右侧直接体验，所有操作都会自动保存在这个浏览器里。",
      features: template.features.slice(),
    });
    busy = false;
    busyKind = null;
    busyDetail = "";
    promptEl.disabled = false;
    setComposerBusy(false);
    setChatBusy(false);
    renderChat();
    updateStudioHeader();
    refreshEngineUI();
    updateCodePanel();
    updateDataPanel();
    mountPreview();
    saveWorkspace();
    setTab("preview");
    scrollChatBottom();
  }

  async function startAIGeneration(prompt) {
    var myToken = ++token;
    busy = true;
    busyKind = "initial";
    busyStep = 0;
    busyIsAI = true;
    busyDetail = "正在检查 " + aiConfig.model + " 的连接设置…";
    current = {
      engine: "ai",
      templateId: null,
      icon: "✦",
      name: "AI 正在想名字…",
      palette: "original",
      prompt: prompt,
      messages: [{ role: "user", content: prompt }],
      data: {},
      code: "",
    };
    clearWorkspace();
    setComposerBusy(true);
    setChatBusy(true);
    promptEl.disabled = true;
    setTab("preview");
    setView("desktop");
    updateStudioHeader();
    refreshEngineUI();
    openStudio(true);
    renderChat();
    showSkeleton("initial");
    resetPill();
    renderSuggestions();

    try {
      var result = await generateWithAI(prompt, function (step, detail) {
        if (myToken !== token) return;
        busyStep = step;
        busyDetail = detail || "";
        updateSkeleton("initial", step, busyDetail);
        renderChat();
      });
      if (myToken !== token) return;
      current.name = result.name;
      current.description = result.description;
      current.icon = result.icon;
      current.code = result.code;
      current.messages.push({ role: "assistant", content: result.summary, features: result.features });
      busy = false;
      busyKind = null;
      busyIsAI = false;
      busyDetail = "";
      promptEl.disabled = false;
      setComposerBusy(false);
      setChatBusy(false);
      renderChat();
      updateStudioHeader();
      refreshEngineUI();
      updateCodePanel();
      updateDataPanel();
      mountPreview();
      saveWorkspace();
      setTab("preview");
      scrollChatBottom();
      showToast("真实 AI 已生成第一版");
    } catch (error) {
      if (myToken !== token) return;
      busy = false;
      busyKind = null;
      busyIsAI = false;
      busyDetail = "";
      promptEl.disabled = false;
      current.messages.push({
        role: "assistant",
        hint: true,
        content: "这次 AI 生成没有完成：" + (error.message || "未知错误") + " 请点击右上角「AI 已连接 / 演示引擎」检查设置，或点击「新建应用」回到输入框重试。",
      });
      setComposerBusy(false);
      setChatBusy(false);
      followupEl.disabled = true;
      sendBtn.disabled = true;
      $$("#suggestRow button").forEach(function (button) { button.disabled = true; });
      renderChat();
      updateStudioHeader();
      refreshEngineUI();
      showPreviewError(error.message || "模型调用没有成功，请查看左侧提示。");
      scrollChatBottom();
    }
  }

  async function applyFollowupAI(text) {
    var myToken = ++token;
    current.messages.push({ role: "user", content: text });
    busy = true;
    busyKind = "update";
    busyIsAI = true;
    busyDetail = "AI 正在阅读现有代码与修改要求…";
    setChatBusy(true);
    renderChat();
    showSkeleton("update");
    resetPill();
    renderSuggestions();

    try {
      var code = await generateAICodeWithRepair(aiEditMessages(current, text), function (step, detail) {
        if (myToken !== token) return;
        busyDetail = detail || "";
        updateSkeleton("update", 1, busyDetail);
        renderChat();
      });
      if (myToken !== token) return;
      var requestedName = extractRequestedName(text);
      current.engine = "ai";
      current.templateId = null;
      current.code = code;
      current.icon = current.icon || "✦";
      if (requestedName) current.name = requestedName;
      current.messages.push({
        role: "assistant",
        content: "真实 AI 已按你的要求完成修改，并保存到浏览器。改动已同步到右侧预览，原有数据会在结构兼容时继续保留。",
        features: [truncateText(text, 32), "代码已通过静态校验", "支持继续对话修改"],
      });
      busy = false;
      busyKind = null;
      busyIsAI = false;
      busyDetail = "";
      setChatBusy(false);
      renderChat();
      updateStudioHeader();
      refreshEngineUI();
      updateCodePanel();
      updateDataPanel();
      mountPreview();
      saveWorkspace();
      setTab("preview");
      scrollChatBottom();
      showToast("AI 已更新应用，原有数据尽量保留");
    } catch (error) {
      if (myToken !== token) return;
      busy = false;
      busyKind = null;
      busyIsAI = false;
      busyDetail = "";
      current.messages.push({
        role: "assistant",
        hint: true,
        content: "这次 AI 修改没有完成：" + (error.message || "未知错误") + " 当前应用仍保持修改前的版本，可以稍后重试。",
      });
      setChatBusy(false);
      renderChat();
      refreshEngineUI();
      mountPreview();
      saveWorkspace();
      scrollChatBottom();
    }
  }

  async function applyFollowup(rawText) {
    if (busy || !current || !current.code) return;
    var text = String(rawText || "").trim();
    if (text.length < 2) {
      showToast("再多说一点你想怎么改吧。");
      followupEl.focus();
      return;
    }
    text = text.slice(0, 1500);
    followupEl.value = "";
    followCount.textContent = "0/1500";
    autoGrow(followupEl, 108);

    if (hasAI()) {
      await applyFollowupAI(text);
      return;
    }

    if (current.engine === "ai") {
      current.messages.push({ role: "user", content: text });
      current.messages.push({
        role: "assistant",
        hint: true,
        content: "这个应用由真实 AI 生成。当前没有连接模型；请点击右上角「演示引擎」重新填写 API Key 后再继续修改。你也可以继续预览和重置数据。",
      });
      saveWorkspace();
      renderChat();
      refreshEngineUI();
      return;
    }

    busyIsAI = false;
    var template = byId[current.templateId];
    var requestedName = extractRequestedName(text);
    var palette = findPalette(text);
    var nameChanged = Boolean(requestedName && requestedName !== current.name);
    var paletteChanged = Boolean(palette && palette.id !== current.palette);

    if (!nameChanged && !paletteChanged) {
      current.messages.push({ role: "user", content: text });
      current.messages.push({
        role: "assistant",
        hint: true,
        content: "当前是浏览器内的演示引擎，我暂时只能为这个应用调整名称与主色。你可以试试“把主色换成海盐蓝”或“改名为「山茶小馆」”；完整版接入模型后，就可以直接修改功能、布局和交互。",
      });
      saveWorkspace();
      renderChat();
      return;
    }

    var myToken = ++token;
    current.messages.push({ role: "user", content: text });
    busy = true;
    busyKind = "update";
    busyDetail = "正在更新名称与主题，并保留现有数据…";
    setChatBusy(true);
    renderChat();
    showSkeleton("update");
    resetPill();

    await sleep(680);
    if (myToken !== token) return;

    var changes = [];
    if (nameChanged) {
      current.name = requestedName;
      changes.push("名称改为「" + requestedName + "」");
    }
    if (paletteChanged) {
      current.palette = palette.id;
      changes.push("主色换成" + palette.label);
    }
    current.code = renderTemplate(template, current.name, current.palette);
    current.messages.push({
      role: "assistant",
      content: "已按你的意见更新：" + changes.join("，") + "。现有应用数据保持不变，新版本可以直接预览。",
      features: [changes.join(" · "), "原有交互与数据保留"],
    });
    busy = false;
    busyKind = null;
    busyDetail = "";
    setChatBusy(false);
    renderChat();
    updateStudioHeader();
    updateCodePanel();
    updateDataPanel();
    mountPreview();
    saveWorkspace();
    setTab("preview");
    scrollChatBottom();
    showToast("已更新，原有数据保持不变");
  }

  function newApplication() {
    if (busy) return;
    token += 1;
    current = null;
    busyKind = null;
    busyIsAI = false;
    busyDetail = "";
    followupEl.value = "";
    followCount.textContent = "0/1500";
    clearWorkspace();
    resetPill();
    refreshEngineUI();
    closeStudio();
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    setTimeout(function () { promptEl.focus({ preventScroll: true }); }, reducedMotion() ? 40 : 450);
    document.title = "Forma · 在线试玩 — 把一句想法，变成能用的应用";
  }

  /* ───────────── Preview bridge messages & parent data ───────────── */

  window.addEventListener("message", function (event) {
    if (!previewFrame || event.source !== previewFrame.contentWindow) return;
    var message = event.data;
    if (!message || message.source !== "forma-demo-preview" || message.type !== "storage") return;
    var clean = cleanData(message.data);
    if (!clean || !current) return;
    current.data = clean;
    pendingData = clean;
    if (pendingDataTimer) clearTimeout(pendingDataTimer);
    pendingDataTimer = setTimeout(function () {
      pendingData = null;
      pendingDataTimer = null;
    }, 250);
    saveWorkspace();
    if (activeTab === "data") updateDataPanel();
  });

  function requestLatestSnapshot() {
    try {
      previewFrame.contentWindow.postMessage({ source: "forma-demo-host", type: "snapshot-request" }, "*");
    } catch (e) {}
  }

  /* ───────────── Events ───────────── */

  generateBtn.addEventListener("click", function () { startGeneration(promptEl.value); });
  promptEl.addEventListener("input", function () {
    autoGrow(promptEl, 240);
    composerError.hidden = true;
  });
  promptEl.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      startGeneration(promptEl.value);
    }
  });

  templateGrid.addEventListener("click", function (event) {
    var use = event.target.closest("[data-use-template]");
    if (use) {
      var t = byId[use.getAttribute("data-use-template")];
      if (!t) return;
      promptEl.value = t.prompt;
      composerError.hidden = true;
      autoGrow(promptEl, 240);
      scrollToComposer();
      return;
    }
    if (event.target.closest("[data-focus-prompt]")) {
      event.preventDefault();
      scrollToComposer();
    }
  });

  $$("[data-template-idea]").forEach(function (button) {
    button.addEventListener("click", function () {
      var t = byId[button.getAttribute("data-template-idea")];
      if (!t) return;
      promptEl.value = t.prompt;
      composerError.hidden = true;
      autoGrow(promptEl, 240);
      scrollToComposer();
    });
  });

  followupEl.addEventListener("input", function () {
    if (followupEl.value.length > 1500) followupEl.value = followupEl.value.slice(0, 1500);
    followCount.textContent = followupEl.value.length + "/1500";
    autoGrow(followupEl, 108);
    setChatBusy(busy);
  });
  followupEl.addEventListener("keydown", function (event) {
    if (event.key === "Enter" && !event.shiftKey && !event.isComposing && event.keyCode !== 229) {
      event.preventDefault();
      if (!busy) applyFollowup(followupEl.value);
    }
  });
  sendBtn.addEventListener("click", function () { if (!busy) applyFollowup(followupEl.value); });

  suggestRow.addEventListener("click", function (event) {
    var button = event.target.closest("[data-idea]");
    if (!button || busy) return;
    followupEl.value = button.getAttribute("data-idea");
    followCount.textContent = followupEl.value.length + "/1500";
    autoGrow(followupEl, 108);
    followupEl.focus();
  });

  newBtn.addEventListener("click", newApplication);

  $$(".tab").forEach(function (button) {
    button.addEventListener("click", function () { setTab(button.getAttribute("data-tab")); });
  });
  $$(".view-switch button").forEach(function (button) {
    button.addEventListener("click", function () { setView(button.getAttribute("data-view")); });
  });

  refreshBtn.addEventListener("click", function () {
    if (!current || !current.code || busy) return;
    requestLatestSnapshot();
    setTimeout(function () {
      if (!current || busy) return;
      setTab("preview");
      mountPreview();
      resetPill();
      showToast("预览已重新载入");
    }, 70);
  });

  downloadBtn.addEventListener("click", function () {
    if (!current || !current.code || busy) return;
    var blob = new Blob([current.code], { type: "text/html;charset=utf-8" });
    var url = URL.createObjectURL(blob);
    var a = document.createElement("a");
    a.href = url;
    a.download = (current.name.replace(/[^\p{L}\p{N}-]+/gu, "-").replace(/^-+|-+$/g, "") || "forma-app") + ".html";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast("HTML 文件已开始下载");
  });

  clearDataBtn.addEventListener("click", function () {
    if (!current || busy) return;
    current.data = {};
    pendingData = null;
    if (pendingDataTimer) { clearTimeout(pendingDataTimer); pendingDataTimer = null; }
    saveWorkspace();
    updateDataPanel();
    mountPreview();
    showToast("应用数据已重置为初始状态");
  });

  aiToggle.addEventListener("click", openAIDialog);
  heroEngineNote.addEventListener("click", openAIDialog);
  aiDialogClose.addEventListener("click", closeAIDialog);
  aiDialog.addEventListener("close", function () { showDialogError(""); });
  aiDialog.addEventListener("click", function (event) {
    if (event.target !== aiDialog) return;
    var rect = aiDialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) {
      closeAIDialog();
    }
  });
  $$("[data-ai-preset]").forEach(function (button) {
    button.addEventListener("click", function () {
      var name = button.getAttribute("data-ai-preset");
      var preset = AI_PRESETS[name];
      if (!preset) return;
      markPreset(name);
      if (name !== "custom") {
        aiBaseUrl.value = preset.baseUrl;
        aiModel.value = preset.model;
      }
      showDialogError("");
    });
  });
  aiForm.addEventListener("submit", function (event) {
    event.preventDefault();
    var base = aiBaseUrl.value.trim().replace(/\/+$/, "");
    var model = aiModel.value.trim();
    var key = aiKey.value.trim();
    var maxTokens = Number(aiMaxTokens.value);
    var error = validateAIConfig(base, model, key, maxTokens);
    if (error) {
      showDialogError(error);
      return;
    }
    aiConfig = {
      baseUrl: base,
      model: model,
      apiKey: key,
      maxTokens: Math.min(Math.max(maxTokens, 1024), 32000),
      preset: aiPreset || "custom",
    };
    persistAIConfig();
    refreshEngineUI();
    closeAIDialog();
    showToast("真实 AI 已启用：下一次生成与修改将使用 " + model);
  });
  aiDisconnect.addEventListener("click", function () {
    aiConfig = null;
    persistAIConfig();
    refreshEngineUI();
    closeAIDialog();
    showToast("已断开真实 AI，回到演示引擎");
  });

  window.addEventListener("pagehide", function () {
    // The iframe bridge also delivers a final snapshot via its pagehide event.
  });

  /* ───────────── Boot ───────────── */

  function boot() {
    loadAIConfig();
    renderTemplates();
    refreshEngineUI();
    var saved = loadWorkspace();
    if (saved) {
      current = saved;
      promptEl.value = saved.prompt;
      autoGrow(promptEl, 240);
      updateStudioHeader();
      renderChat();
      updateCodePanel();
      updateDataPanel();
      setTab("preview");
      setView("desktop");
      setChatBusy(false);
      resetPill();
      refreshEngineUI();
      openStudio(false);
      // Let layout settle so the restored iframe gets its real desktop width
      // before the app's responsive JS runs.
      window.requestAnimationFrame(function () {
        window.requestAnimationFrame(function () {
          if (current && current.code) mountPreview();
        });
      });
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
