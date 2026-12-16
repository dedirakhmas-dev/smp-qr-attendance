/* =========================================
   VERCEL FRONTEND - APPS SCRIPT BRIDGE CLIENT
   Mempertahankan sintaks google.script.run lama.
========================================= */
(function () {
  const BRIDGE_URL = window.APP_CONFIG?.BRIDGE_URL || "";
  const BRIDGE_ORIGIN = (() => {
    try { return new URL(BRIDGE_URL).origin; } catch (_) { return ""; }
  })();
  let bridgeFrame = null;
  let ready = false;
  let initPromise = null;
  const pending = new Map();
  let sequence = 0;

  function ensureBridge() {
    if (ready && bridgeFrame?.contentWindow) return Promise.resolve();
    if (initPromise) return initPromise;
    if (!BRIDGE_URL) return Promise.reject(new Error("BRIDGE_URL belum dikonfigurasi."));
    initPromise = new Promise((resolve, reject) => {
      bridgeFrame = document.createElement("iframe");
      bridgeFrame.id = "appsScriptBridge";
      bridgeFrame.src = BRIDGE_URL;
      bridgeFrame.title = "Apps Script API Bridge";
      bridgeFrame.setAttribute("aria-hidden", "true");
      bridgeFrame.style.cssText = "position:fixed;width:1px;height:1px;left:-10px;bottom:-10px;border:0;opacity:0;pointer-events:none";
      const timeout = setTimeout(() => {
        initPromise = null;
        reject(new Error("Bridge Apps Script tidak merespons. Periksa URL deployment dan izin akses."));
      }, 25000);
      bridgeFrame.addEventListener("load", () => {
        clearTimeout(timeout);
        ready = true;
        resolve();
      }, { once: true });
      bridgeFrame.addEventListener("error", () => {
        clearTimeout(timeout);
        initPromise = null;
        reject(new Error("Gagal memuat Bridge Apps Script."));
      }, { once: true });
      document.body.appendChild(bridgeFrame);
    });
    return initPromise;
  }

  window.addEventListener("message", event => {
    if (!bridgeFrame || event.source !== bridgeFrame.contentWindow) return;
    const originHost = (() => { try { return new URL(event.origin).hostname; } catch (_) { return ""; } })();
    const trustedGoogleOrigin = originHost === "script.google.com" ||
      (originHost.endsWith(".googleusercontent.com") && originHost !== "googleusercontent.com");
    if (!trustedGoogleOrigin) return;
    const msg = event.data || {};
    if (msg.type !== "SMPQR_BRIDGE_RESPONSE") return;
    const item = pending.get(msg.id);
    if (!item) return;
    pending.delete(msg.id);
    if (msg.ok) item.success?.(msg.result);
    else item.failure?.({ message: msg.error || "Permintaan ke server gagal." });
  });

  function invoke(method, args, success, failure) {
    ensureBridge().then(() => {
      const id = "req_" + (++sequence) + "_" + Date.now();
      pending.set(id, { success, failure });
      bridgeFrame.contentWindow.postMessage({
        type: "SMPQR_BRIDGE_REQUEST",
        id,
        method,
        args
      }, BRIDGE_ORIGIN);
      setTimeout(() => {
        const item = pending.get(id);
        if (!item) return;
        pending.delete(id);
        item.failure?.({ message: "Permintaan server melewati batas waktu." });
      }, 60000);
    }).catch(err => failure?.({ message: err.message || String(err) }));
  }

  function makeRunner(success, failure) {
    return new Proxy({}, {
      get(_target, property) {
        if (property === "withSuccessHandler") return fn => makeRunner(fn, failure);
        if (property === "withFailureHandler") return fn => makeRunner(success, fn);
        if (property === "withUserObject") return () => makeRunner(success, failure);
        if (typeof property !== "string") return undefined;
        return (...args) => invoke(property, args, success, failure);
      }
    });
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = makeRunner(null, null);
})();
