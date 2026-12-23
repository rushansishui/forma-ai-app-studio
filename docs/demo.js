/* Forma online playground — browser-only demo engine. No dependencies, no network. */
(function () {
  "use strict";

  var DATA = window.FORMA_DEMO_DATA;
  if (!DATA || !Array.isArray(DATA.templates)) {
    document.body.innerHTML = '<p style="padding:30px;font-family:sans-serif">模板数据加载失败，请刷新页面。</p>';
    return;
  }

  var WORKSPACE_KEY = "forma-static-workspace-v1";
  var T_MAX = DATA.templates.length;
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

  var current = null;
  var busy = false;
  var busyKind = null;
  var busyStep = 0;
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
        v: 1,
        templateId: current.templateId,
        name: current.name,
        palette: current.palette,
        prompt: current.prompt,
        messages: current.messages,
        data: current.data,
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
      if (!parsed || !parsed.v || !byId[parsed.templateId]) return null;
      var template = byId[parsed.templateId];
      var name = sanitizeAppName(parsed.name, template.appName) || template.appName;
      var paletteId = paletteById[parsed.palette] ? parsed.palette : "original";
      var prompt = typeof parsed.prompt === "string" ? parsed.prompt.slice(0, 2000) : template.prompt;
      var messages = Array.isArray(parsed.messages)
        ? parsed.messages.filter(function (m) { return m && (m.role === "user" || m.role === "assistant") && typeof m.content === "string"; }).slice(-40).map(function (m) {
            return { role: m.role, content: m.content.slice(0, 1800), features: Array.isArray(m.features) ? m.features.slice(0, 6) : undefined, hint: Boolean(m.hint) };
          })
        : [];
      if (!messages.length) {
        messages = [
          { role: "user", content: prompt },
          { role: "assistant", content: "已经为「" + name + "」搭好第一版。你可以在右侧直接体验，所有操作都会保存在这个浏览器里。", features: template.features.slice() },
        ];
      }
      return {
        templateId: template.id,
        name: name,
        palette: paletteId,
        prompt: prompt,
        messages: messages,
        data: cleanData(parsed.data) || {},
        code: renderTemplate(template, name, paletteId),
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
        '<p>这个在线试玩版内置 7 个可操作的应用起点。完整源码接入模型后，可以根据任意描述生成全新应用。</p>' +
        '<a class="tcta-link" href="#hero-composer" data-focus-prompt><span>回到输入框</span><span aria-hidden="true">↗</span></a>' +
      '</article>';
    templateGrid.innerHTML = cards;
    suggestRow.innerHTML = [
      "把主色换成海盐蓝",
      "改名为「山茶小馆」",
      "换成森林绿",
    ].map(function (idea) {
      return '<button type="button" data-idea="' + escapeHtml(idea) + '">' + escapeHtml(idea) + '</button>';
    }).join("");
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
    followupEl.disabled = isBusy;
    sendBtn.disabled = isBusy || followupEl.value.trim().length < 2;
    newBtn.disabled = isBusy;
    $$("#suggestRow button").forEach(function (button) { button.disabled = isBusy; });
  }

  function updateStudioHeader() {
    if (!current) return;
    var t = byId[current.templateId];
    studioName.textContent = current.name;
    studioIcon.textContent = t.icon;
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
      small.textContent = "BUILDING FIRST DRAFT";
      var title = document.createElement("h3");
      title.textContent = "正在把想法变成第一版";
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
      detail.textContent = STAGES[Math.min(busyStep, STAGES.length - 1)].detail;
      card.appendChild(small);
      card.appendChild(title);
      card.appendChild(ol);
      card.appendChild(detail);
    } else {
      var small2 = document.createElement("small");
      small2.textContent = "REVISING LOCAL PREVIEW";
      var title2 = document.createElement("h3");
      title2.textContent = "正在把这轮修改写进应用";
      var detail2 = document.createElement("div");
      detail2.className = "gen-detail";
      detail2.textContent = "正在更新名称与主题，并保留现有应用数据…";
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

  function updateSkeleton(kind, step) {
    if (kind === "initial") {
      stageTitle.textContent = "正在搭建第一版";
      stageDetail.textContent = STAGES[Math.min(step, STAGES.length - 1)].detail;
    } else {
      stageTitle.textContent = "正在更新应用";
      stageDetail.textContent = "正在写入名称与主题，并保留现有数据…";
    }
  }

  function showSkeleton(kind) {
    skeleton.hidden = false;
    stageWrap.hidden = true;
    updateSkeleton(kind, 0);
  }

  function mountPreview() {
    if (!current || !current.code) return;
    skeleton.hidden = true;
    stageWrap.hidden = false;
    previewFrame.srcdoc = buildPreviewDocument(current.code, current.data);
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

    var template = chooseTemplate(prompt);
    var name = extractRequestedName(prompt) || template.appName;
    name = sanitizeAppName(name, template.appName) || template.appName;
    var palette = findPalette(prompt);

    var myToken = ++token;
    busy = true;
    busyKind = "initial";
    busyStep = 0;
    current = {
      templateId: template.id,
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
    promptEl.disabled = false;
    setComposerBusy(false);
    setChatBusy(false);
    renderChat();
    updateStudioHeader();
    updateCodePanel();
    updateDataPanel();
    mountPreview();
    saveWorkspace();
    setTab("preview");
    scrollChatBottom();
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
    followupEl.value = "";
    followCount.textContent = "0/1500";
    clearWorkspace();
    resetPill();
    closeStudio();
    window.scrollTo({ top: 0, behavior: reducedMotion() ? "auto" : "smooth" });
    setTimeout(function () { promptEl.focus({ preventScroll: true }); }, reducedMotion() ? 40 : 450);
    document.title = "Forma · 在线试玩 — 把一句想法，变成能用的应用";
  }

  function handleNameInputOnBlur() {
    // Reserved for a future inline rename control; name changes go through chat.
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

  window.addEventListener("pagehide", function () {
    // The iframe bridge also delivers a final snapshot via its pagehide event.
  });

  /* ───────────── Boot ───────────── */

  function boot() {
    renderTemplates();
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
