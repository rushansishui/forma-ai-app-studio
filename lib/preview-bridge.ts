/**
 * Generated apps run inside a sandboxed, opaque-origin iframe. Native
 * localStorage is unavailable there, so we install a compatible in-memory
 * Storage implementation and synchronise snapshots with the platform.
 *
 * Preview mode  → postMessage to the builder, which saves via our API.
 * Public mode   → PUT directly to /api/public/[slug]/data.
 *
 * This module is shared by server routes and the client, so keep it free of
 * Node-only APIs.
 */

export type PreviewMode = "preview" | "public";

interface BuildPreviewOptions {
  code: string;
  data: Record<string, string>;
  appId: string;
  mode: PreviewMode;
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function cspFor(mode: PreviewMode): string {
  const connect = mode === "public" ? "'self'" : "'none'";
  return [
    "default-src 'none'",
    "script-src 'unsafe-inline'",
    "style-src 'unsafe-inline' https:",
    "img-src https: http: data: blob:",
    "font-src https: data:",
    "media-src https: data: blob:",
    "connect-src " + connect,
    "frame-src 'none'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

function bridgeScript(mode: PreviewMode): string {
  // Plain ES5-ish JS on purpose: this executes before the generated app and
  // must have as few failure modes as possible across browsers.
  return `
(function () {
  "use strict";
  var boot = window.__FORMA_BOOT__ || { data: {}, mode: "preview", appId: "" };
  var MODE = boot.mode || "preview";
  var APP_ID = boot.appId || "";
  var hasOwn = Object.prototype.hasOwnProperty;
  var flushLocalNow = null;

  function copy(input) {
    var out = {};
    if (!input || typeof input !== "object") return out;
    Object.keys(input).forEach(function (key) {
      try { out[String(key)] = String(input[key]); } catch (error) {}
    });
    return out;
  }

  function deliver(storageName, data) {
    var snapshot = copy(data);
    if (MODE === "public") {
      try {
        fetch("/api/public/" + encodeURIComponent(APP_ID) + "/data", {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ data: snapshot }),
          keepalive: true
        }).catch(function () {});
      } catch (error) {}
      return;
    }
    try {
      if (window.parent && window.parent !== window) {
        window.parent.postMessage({
          source: "forma-preview",
          type: "storage",
          appId: APP_ID,
          storage: storageName,
          data: snapshot
        }, "*");
      }
    } catch (error) {}
  }

  function installStorage(name, initial) {
    var memory = copy(initial);
    var queued = {};
    var flushTimer = null;

    function schedule(storageName) {
      queued[storageName] = true;
      if (flushTimer) return;
      flushTimer = setTimeout(function () {
        flushTimer = null;
        var keys = Object.keys(queued);
        queued = {};
        keys.forEach(function (key) {
          if (key === "localStorage") deliver("localStorage", memory);
        });
      }, 60);
    }

    var api = {};
    Object.defineProperty(api, "length", {
      enumerable: false,
      get: function () { return Object.keys(memory).length; }
    });
    api.getItem = function (key) {
      key = String(key);
      return hasOwn.call(memory, key) ? memory[key] : null;
    };
    api.setItem = function (key, value) {
      key = String(key);
      memory[key] = String(value);
      schedule(name);
    };
    api.removeItem = function (key) {
      delete memory[String(key)];
      schedule(name);
    };
    api.clear = function () {
      memory = {};
      schedule(name);
    };
    api.key = function (index) {
      var keys = Object.keys(memory);
      index = Number(index);
      return index >= 0 && index < keys.length ? keys[index] : null;
    };

    var proxy = new Proxy(api, {
      get: function (target, prop) {
        if (prop === Symbol.toStringTag) return "Storage";
        if (typeof prop === "string" && hasOwn.call(target, prop)) return target[prop];
        if (typeof prop === "string" && hasOwn.call(memory, prop)) return memory[prop];
        return undefined;
      },
      set: function (target, prop, value) {
        if (typeof prop === "string" && hasOwn.call(target, prop) && typeof target[prop] === "function") {
          return true;
        }
        memory[String(prop)] = String(value);
        schedule(name);
        return true;
      },
      deleteProperty: function (target, prop) {
        delete memory[String(prop)];
        schedule(name);
        return true;
      },
      ownKeys: function () { return Object.keys(memory); },
      getOwnPropertyDescriptor: function (target, prop) {
        if (typeof prop === "string" && hasOwn.call(memory, prop)) {
          return { value: memory[prop], writable: true, enumerable: true, configurable: true };
        }
        return Object.getOwnPropertyDescriptor(target, prop);
      }
    });

    if (name === "localStorage") {
      flushLocalNow = function () {
        if (flushTimer) {
          clearTimeout(flushTimer);
          flushTimer = null;
        }
        queued = {};
        deliver("localStorage", memory);
      };
    }

    try {
      Object.defineProperty(window, name, {
        configurable: true,
        enumerable: true,
        get: function () { return proxy; }
      });
    } catch (error) {
      try { window[name] = proxy; } catch (ignored) {}
    }
  }

  installStorage("localStorage", boot.data || {});
  installStorage("sessionStorage", {});

  window.addEventListener("pagehide", function () {
    if (typeof flushLocalNow === "function") flushLocalNow();
  });
  try {
    document.addEventListener("visibilitychange", function () {
      if (document.visibilityState === "hidden" && typeof flushLocalNow === "function") {
        flushLocalNow();
      }
    });
  } catch (error) {}
  window.addEventListener("message", function (event) {
    if (event.source !== window.parent) return;
    var message = event.data;
    if (!message || message.source !== "forma-host" || message.type !== "snapshot-request") {
      return;
    }
    if (typeof flushLocalNow === "function") flushLocalNow();
  });

  try {
    if (window.parent && window.parent !== window) {
      window.parent.postMessage({
        source: "forma-preview",
        type: "ready",
        appId: APP_ID
      }, "*");
    }
  } catch (error) {}
})();
`;
}

/**
 * Injects the storage bridge, boot data and a strict Content-Security-Policy
 * into a generated HTML document. Theme placeholders are already resolved by
 * this point; this function never changes app markup or styles.
 */
export function buildPreviewDocument({
  code,
  data,
  appId,
  mode,
}: BuildPreviewOptions): string {
  // Multiple CSP policies are enforced as an intersection. A model or bundled
  // template may already ship a restrictive meta CSP, so replace it with the
  // platform policy that matches this mode (preview uses postMessage; public
  // apps need to PUT their own data back to the same origin).
  const cleanCode = code.replace(
    /<meta\b[^>]*http-equiv\s*=\s*(?:"Content-Security-Policy"|'Content-Security-Policy'|Content-Security-Policy)[^>]*>/gi,
    "",
  );
  const boot = {
    data: data && typeof data === "object" ? data : {},
    mode,
    appId,
  };
  const injection = [
    `<meta http-equiv="Content-Security-Policy" content="${cspFor(mode)}" data-forma-csp="true">`,
    ...(mode === "public"
      ? [`<link rel="icon" href="/icon.svg" type="image/svg+xml" data-forma-icon="true">`]
      : []),
    `<script data-forma-boot="true">window.__FORMA_BOOT__=${safeJsonForScript(boot)};</script>`,
    `<script data-forma-bridge="true">${bridgeScript(mode)}</script>`,
  ].join("");

  // Prefer injecting immediately after <head> so the bridge exists before any
  // generated script. Fall back gracefully if a model omitted the head tag.
  const headMatch = cleanCode.match(/<head(?:\s[^>]*)?>/i);
  if (headMatch && headMatch.index !== undefined) {
    const at = headMatch.index + headMatch[0].length;
    return cleanCode.slice(0, at) + injection + cleanCode.slice(at);
  }
  const htmlMatch = cleanCode.match(/<html(?:\s[^>]*)?>/i);
  if (htmlMatch && htmlMatch.index !== undefined) {
    const at = htmlMatch.index + htmlMatch[0].length;
    return cleanCode.slice(0, at) + `<head>${injection}</head>` + cleanCode.slice(at);
  }
  return `<!doctype html><html><head>${injection}</head><body>${cleanCode}</body></html>`;
}

/** Lightweight, human-readable stats for the builder's Data tab. */
export function describePreviewData(data: Record<string, string>) {
  const keys = Object.keys(data);
  const bytes = new Blob([JSON.stringify(data)]).size;
  return { keys: keys.length, bytes };
}
