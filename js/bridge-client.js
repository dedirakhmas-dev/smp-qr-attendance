
/* =========================================
   VERCEL FRONTEND - APPS SCRIPT BRIDGE
   Kompatibel dengan pola google.script.run.
   SMP QR ATTENDANCE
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

  /* =========================================
     VALIDASI ORIGIN GOOGLE
  ========================================= */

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

  /* =========================================
     DEBUG
  ========================================= */

  function debug(message, data) {
    console.log('[SMPQR BRIDGE] ' + message, data || '');
  }

  /* =========================================
     GAGAL INISIALISASI
  ========================================= */

  function failInitialization(message) {
    if (initTimeout) {
      clearTimeout(initTimeout);
      initTimeout = null;
    }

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

    debug('INITIALIZATION FAILED', message);

    if (reject) {
      reject(new Error(message));
    }
  }

  /* =========================================
     INISIALISASI BRIDGE
  ========================================= */

  function ensureBridge() {
    if (ready && bridgeFrame?.contentWindow) {
      return Promise.resolve();
    }

    if (initPromise) {
      return initPromise;
    }

    if (!BRIDGE_URL) {
      return Promise.reject(
        new Error('BRIDGE_URL belum dikonfigurasi.')
      );
    }

    let parsedUrl;

    try {
      parsedUrl = new URL(BRIDGE_URL);
    } catch (error) {
      return Promise.reject(
        new Error('Format BRIDGE_URL tidak valid.')
      );
    }

    if (
      parsedUrl.protocol !== 'https:' ||
      parsedUrl.hostname !== 'script.google.com' ||
      !parsedUrl.pathname.endsWith('/exec')
    ) {
      return Promise.reject(
        new Error(
          'BRIDGE_URL harus menggunakan URL Web App HTTPS Apps Script yang berakhiran /exec.'
        )
      );
    }

    initPromise = new Promise(function (resolve, reject) {
      initResolve = resolve;
      initReject = reject;

      bridgeFrame = document.createElement('iframe');

      bridgeFrame.id = 'appsScriptBridge';
      bridgeFrame.src = BRIDGE_URL;
      bridgeFrame.title = 'Apps Script API Bridge';

      bridgeFrame.setAttribute('aria-hidden', 'true');
      bridgeFrame.setAttribute('tabindex', '-1');

      bridgeFrame.style.cssText = [
        'position:fixed',
        'width:1px',
        'height:1px',
        'left:-10px',
        'bottom:-10px',
        'border:0',
        'opacity:0',
        'pointer-events:none'
      ].join(';');

      bridgeFrame.addEventListener('error', function () {
        failInitialization(
          'Gagal memuat iframe Bridge Apps Script.'
        );
      }, { once: true });

      initTimeout = setTimeout(function () {
        failInitialization(
          'Bridge Apps Script tidak mengirim sinyal siap. Periksa URL deployment, routing doGet(e), dan izin akses.'
        );
      }, 30000);

      debug('LOADING BRIDGE', BRIDGE_URL);

      document.body.appendChild(bridgeFrame);
    });

    return initPromise;
  }

  /* =========================================
     MENERIMA PESAN DARI BRIDGE
  ========================================= */

  window.addEventListener('message', function (event) {
     console.log('[PARENT RECEIVED MESSAGE]', {
  origin: event.origin,
  data: event.data,
  sourceMatch: !!bridgeFrame &&
    event.source === bridgeFrame.contentWindow
});

    // Pastikan iframe sudah tersedia.
    if (!bridgeFrame || !bridgeFrame.contentWindow) {
      return;
    }

    // Pastikan pesan berasal dari iframe Bridge.
    if (event.source !== bridgeFrame.contentWindow) {
      return;
    }

    // Pastikan origin merupakan domain Google yang diizinkan.
    if (!isTrustedGoogleOrigin(event.origin)) {
      debug('ORIGIN DITOLAK', event.origin);
      return;
    }

    const msg = event.data || {};

    /* -----------------------------------------
       SINYAL READY
    ----------------------------------------- */

    if (msg.type === 'SMPQR_BRIDGE_READY') {

      if (ready) return;

      bridgeOrigin = event.origin;
      ready = true;

      if (initTimeout) {
        clearTimeout(initTimeout);
        initTimeout = null;
      }

      debug('BRIDGE READY', {
        origin: bridgeOrigin,
        url: BRIDGE_URL
      });

      const resolve = initResolve;

      initResolve = null;
      initReject = null;

      if (resolve) resolve();

      return;
    }

    /* -----------------------------------------
       RESPONS BACKEND
    ----------------------------------------- */

    if (msg.type !== 'SMPQR_BRIDGE_RESPONSE') {
      return;
    }

    if (typeof msg.id !== 'string') {
      return;
    }

    const item = pending.get(msg.id);

    if (!item) {
      return;
    }

    pending.delete(msg.id);

    if (item.timer) {
      clearTimeout(item.timer);
    }

    if (msg.ok) {
      debug('REQUEST SUCCESS', msg.id);

      item.success?.(
        msg.result,
        item.userObject
      );
    } else {
      debug('REQUEST FAILED', {
        id: msg.id,
        error: msg.error
      });

      item.failure?.({
        message: msg.error || 'Permintaan ke server gagal.'
      }, item.userObject);
    }
  });

  /* =========================================
     MEMANGGIL BACKEND
  ========================================= */

  function invoke(
    method,
    args,
    success,
    failure,
    userObject
  ) {
    ensureBridge()
      .then(function () {

        if (!ready || !bridgeFrame?.contentWindow) {
          throw new Error('Bridge belum siap.');
        }

        const id =
          'req_' + (++sequence) + '_' + Date.now();

        const item = {
          success: success,
          failure: failure,
          userObject: userObject,
          timer: null
        };

        pending.set(id, item);

        try {
          bridgeFrame.contentWindow.postMessage({
            type: 'SMPQR_BRIDGE_REQUEST',
            id: id,
            method: method,
            args: args
          }, bridgeOrigin);

          debug('REQUEST SENT', {
            id: id,
            method: method,
            origin: bridgeOrigin
          });

        } catch (error) {
          pending.delete(id);

          failure?.({
            message: error.message ||
              'Gagal mengirim permintaan ke Bridge.'
          }, userObject);

          return;
        }

        item.timer = setTimeout(function () {
          const current = pending.get(id);

          if (!current) return;

          pending.delete(id);

          current.failure?.({
            message: 'Permintaan server melewati batas waktu.'
          }, current.userObject);

        }, 60000);

      })
      .catch(function (error) {
        debug('REQUEST ERROR', error.message);

        failure?.({
          message: error.message || String(error)
        }, userObject);
      });
  }

  /* =========================================
     GOOGLE SCRIPT RUN COMPATIBILITY
  ========================================= */

  function makeRunner(success, failure, userObject) {

    return new Proxy({}, {

      get: function (_target, property) {

        if (property === 'withSuccessHandler') {
          return function (fn) {
            return makeRunner(fn, failure, userObject);
          };
        }

        if (property === 'withFailureHandler') {
          return function (fn) {
            return makeRunner(success, fn, userObject);
          };
        }

        if (property === 'withUserObject') {
          return function (value) {
            return makeRunner(success, failure, value);
          };
        }

        if (typeof property !== 'string') {
          return undefined;
        }

        return function () {
          invoke(
            property,
            Array.prototype.slice.call(arguments),
            success,
            failure,
            userObject
          );
        };
      }
    });
  }

  /* =========================================
     INISIALISASI GOOGLE SCRIPT RUN
  ========================================= */

  window.google = window.google || {};
  window.google.script = window.google.script || {};

  window.google.script.run = makeRunner(
    null,
    null,
    undefined
  );

  debug('CLIENT INITIALIZED');

})();
