/* =========================================
   VERCEL FRONTEND - APPS SCRIPT BRIDGE
   Kompatibel dengan pola google.script.run.
========================================= */
(function () {
  'use strict';

  const BRIDGE_URL = window.APP_CONFIG?.BRIDGE_URL || '';
  let bridgeOrigin = '';
  let bridgeFrame = null;
  let ready = false;
  let initPromise = null;
  let initResolve = null;
  let initReject = null;
  let initTimeout = null;
  const pending = new Map();
  let sequence = 0;

  function isTrustedGoogleOrigin(origin) {
  try {
    const url = new URL(origin);
    const host = url.hostname.toLowerCase();

    return url.protocol === 'https:' && (
      host === 'script.google.com' ||
      host === 'googleusercontent.com' ||
      host.endsWith('.googleusercontent.com')
    );
  } catch (error) {
    return false;
  }
}

  function failInitialization(message) {
    if (initTimeout) clearTimeout(initTimeout);
    initTimeout = null;
    ready = false;
    bridgeOrigin = '';
    const reject = initReject;
    initPromise = null;
    initResolve = null;
    initReject = null;
    if (bridgeFrame) {
      bridgeFrame.remove();
      bridgeFrame = null;
    }
    reject?.(new Error(message));
  }

  function ensureBridge() {
    if (ready && bridgeFrame?.contentWindow) return Promise.resolve();
    if (initPromise) return initPromise;

    if (!BRIDGE_URL) {
      return Promise.reject(new Error('BRIDGE_URL belum dikonfigurasi.'));
    }

    let parsedUrl;
    try {
      parsedUrl = new URL(BRIDGE_URL);
    } catch (_) {
      return Promise.reject(new Error('Format BRIDGE_URL tidak valid.'));
    }

    if (parsedUrl.protocol !== 'https:' || parsedUrl.hostname !== 'script.google.com') {
      return Promise.reject(new Error('BRIDGE_URL harus menggunakan URL Web App HTTPS dari script.google.com.'));
    }

    initPromise = new Promise((resolve, reject) => {
      initResolve = resolve;
      initReject = reject;

      bridgeFrame = document.createElement('iframe');
      bridgeFrame.id = 'appsScriptBridge';
      bridgeFrame.src = BRIDGE_URL;
      bridgeFrame.title = 'Apps Script API Bridge';
      bridgeFrame.setAttribute('aria-hidden', 'true');
      bridgeFrame.setAttribute('tabindex', '-1');
      bridgeFrame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;bottom:-10px;border:0;opacity:0;pointer-events:none';

      bridgeFrame.addEventListener('error', function () {
        failInitialization('Gagal memuat Bridge Apps Script.');
      }, { once: true });

      initTimeout = setTimeout(function () {
        failInitialization('Bridge Apps Script tidak mengirim sinyal siap. Periksa URL deployment, routing doGet(e), dan izin akses.');
      }, 30000);

      document.body.appendChild(bridgeFrame);
    });

    return initPromise;
  }

  window.addEventListener('message', function (event) {
     console.log('[SMPQR BRIDGE DEBUG]', {
  origin: event.origin,
  data: event.data,
  sourceMatch: event.source === bridgeFrame.contentWindow
});
    if (event.source !== bridgeFrame.contentWindow) return;
   if (!isTrustedGoogleOrigin(event.origin)) return;

    const msg = event.data || {};

    if (msg.type === 'SMPQR_BRIDGE_READY') {
      bridgeOrigin = event.origin;
      ready = true;
      if (initTimeout) clearTimeout(initTimeout);
      initTimeout = null;
      const resolve = initResolve;
      initResolve = null;
      initReject = null;
      resolve?.();
      return;
    }

    if (msg.type !== 'SMPQR_BRIDGE_RESPONSE') return;

    const item = pending.get(msg.id);
    if (!item) return;
    pending.delete(msg.id);

    if (msg.ok) item.success?.(msg.result, item.userObject);
    else item.failure?.({ message: msg.error || 'Permintaan ke server gagal.' }, item.userObject);
  });

  function invoke(method, args, success, failure, userObject) {
    ensureBridge().then(function () {
      const id = 'req_' + (++sequence) + '_' + Date.now();
      pending.set(id, {
        success: success,
        failure: failure,
        userObject: userObject
      });

      try {
        // Origin aktual didapat dari READY, sehingga tetap cocok ketika
        // Google mengalihkan /exec ke script.googleusercontent.com.
        bridgeFrame.contentWindow.postMessage({
          type: 'SMPQR_BRIDGE_REQUEST',
          id: id,
          method: method,
          args: args
        }, bridgeOrigin);
      } catch (error) {
        pending.delete(id);
        failure?.({ message: error.message || 'Gagal mengirim permintaan ke Bridge.' }, userObject);
        return;
      }

      setTimeout(function () {
        const item = pending.get(id);
        if (!item) return;
        pending.delete(id);
        item.failure?.({ message: 'Permintaan server melewati batas waktu.' }, item.userObject);
      }, 60000);
    }).catch(function (error) {
      failure?.({ message: error.message || String(error) }, userObject);
    });
  }

  function makeRunner(success, failure, userObject) {
    return new Proxy({}, {
      get: function (_target, property) {
        if (property === 'withSuccessHandler') {
          return function (fn) { return makeRunner(fn, failure, userObject); };
        }
        if (property === 'withFailureHandler') {
          return function (fn) { return makeRunner(success, fn, userObject); };
        }
        if (property === 'withUserObject') {
          return function (value) { return makeRunner(success, failure, value); };
        }
        if (typeof property !== 'string') return undefined;
        return function () {
          invoke(property, Array.prototype.slice.call(arguments), success, failure, userObject);
        };
      }
    });
  }

  window.google = window.google || {};
  window.google.script = window.google.script || {};
  window.google.script.run = makeRunner(null, null, undefined);
})();
