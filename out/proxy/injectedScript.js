"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateInjectedScript = generateInjectedScript;
/**
 * Generates the JavaScript that gets injected into browser pages via the proxy.
 * Captures mouse, clicks, keypresses, console, errors, network, DOM mutations,
 * SPA navigation, and page visibility — all sent via WebSocket.
 */
function generateInjectedScript(sessionId, wsPort) {
    return `
<script data-devrecorder="true">
(function() {
  'use strict';
  var SESSION_ID = '${sessionId}';
  var WS_URL = 'ws://localhost:${wsPort}';
  var ws = null;
  var reconnectDelay = 1000;
  var maxReconnectDelay = 30000;
  var messageQueue = [];

  function connect() {
    try {
      ws = new WebSocket(WS_URL);
    } catch(e) { return; }

    ws.onopen = function() {
      reconnectDelay = 1000;
      send('browser_connected', { url: window.location.href, userAgent: navigator.userAgent });
      // Flush queued messages
      while (messageQueue.length > 0) {
        var msg = messageQueue.shift();
        try { ws.send(msg); } catch(e) {}
      }
    };

    ws.onclose = function() {
      // Reconnect with exponential backoff
      setTimeout(function() {
        reconnectDelay = Math.min(reconnectDelay * 2, maxReconnectDelay);
        connect();
      }, reconnectDelay);
    };

    ws.onerror = function() {
      // Will trigger onclose
    };
  }

  function send(type, data) {
    var msg = JSON.stringify({ session: SESSION_ID, ts: Date.now(), type: type, data: data });
    if (ws && ws.readyState === WebSocket.OPEN) {
      try { ws.send(msg); } catch(e) { messageQueue.push(msg); }
    } else {
      if (messageQueue.length < 500) { messageQueue.push(msg); }
    }
  }

  // --- Mouse movement (throttled to 100ms) ---
  var lastMouseTime = 0;
  document.addEventListener('mousemove', function(e) {
    var now = Date.now();
    if (now - lastMouseTime > 100) {
      lastMouseTime = now;
      send('browser_mouse', { x: e.clientX, y: e.clientY, pageX: e.pageX, pageY: e.pageY });
    }
  }, { passive: true });

  // --- Clicks ---
  document.addEventListener('click', function(e) {
    var target = e.target;
    send('browser_click', {
      x: e.clientX, y: e.clientY,
      target: target.tagName,
      targetId: target.id || '',
      targetClass: target.className || '',
      text: (target.innerText || '').slice(0, 100)
    });
  }, { passive: true });

  // --- Keypresses ---
  document.addEventListener('keydown', function(e) {
    send('browser_keydown', { key: e.key, code: e.code, ctrl: e.ctrlKey, shift: e.shiftKey, alt: e.altKey, meta: e.metaKey });
  }, { passive: true });

  // --- Console capture ---
  ['log', 'warn', 'error', 'info', 'debug'].forEach(function(level) {
    var orig = console[level];
    console[level] = function() {
      var args = Array.prototype.slice.call(arguments);
      send('browser_console', { level: level, args: args.map(function(a) {
        try { return JSON.stringify(a); } catch(e) { return String(a); }
      })});
      orig.apply(console, arguments);
    };
  });

  // --- Unhandled errors ---
  window.addEventListener('error', function(e) {
    send('browser_error', { message: e.message, filename: e.filename, line: e.lineno, col: e.colno });
  });

  // --- Unhandled promise rejections ---
  window.addEventListener('unhandledrejection', function(e) {
    send('browser_promise_rejection', { reason: String(e.reason) });
  });

  // --- Fetch interception ---
  var origFetch = window.fetch;
  window.fetch = function(input, init) {
    var url = typeof input === 'string' ? input : (input && input.url ? input.url : String(input));
    var method = ((init && init.method) || 'GET').toUpperCase();
    var startTime = Date.now();
    return origFetch.apply(this, arguments).then(function(res) {
      send('browser_network', { url: url, method: method, status: res.status, duration: Date.now() - startTime });
      return res;
    }).catch(function(err) {
      send('browser_network_error', { url: url, method: method, error: String(err) });
      throw err;
    });
  };

  // --- XHR interception ---
  var origXHROpen = XMLHttpRequest.prototype.open;
  var origXHRSend = XMLHttpRequest.prototype.send;
  XMLHttpRequest.prototype.open = function(method, url) {
    this._drMethod = method;
    this._drUrl = url;
    return origXHROpen.apply(this, arguments);
  };
  XMLHttpRequest.prototype.send = function() {
    var self = this;
    var startTime = Date.now();
    this.addEventListener('load', function() {
      send('browser_xhr', { url: self._drUrl, method: self._drMethod, status: self.status, duration: Date.now() - startTime });
    });
    this.addEventListener('error', function() {
      send('browser_network_error', { url: self._drUrl, method: self._drMethod, error: 'XHR Error' });
    });
    return origXHRSend.apply(this, arguments);
  };

  // --- DOM mutations (throttled to 1 per 500ms) ---
  var lastMutationTime = 0;
  var pendingMutations = { added: 0, removed: 0 };
  var mutationFlushTimer = null;

  function flushMutations() {
    if (pendingMutations.added > 0 || pendingMutations.removed > 0) {
      send('browser_dom_mutation', {
        addedNodes: pendingMutations.added,
        removedNodes: pendingMutations.removed,
        url: window.location.href
      });
      pendingMutations.added = 0;
      pendingMutations.removed = 0;
    }
    mutationFlushTimer = null;
  }

  if (typeof MutationObserver !== 'undefined') {
    var mutationObserver = new MutationObserver(function(mutations) {
      for (var i = 0; i < mutations.length; i++) {
        pendingMutations.added += mutations[i].addedNodes.length;
        pendingMutations.removed += mutations[i].removedNodes.length;
      }
      if (!mutationFlushTimer) {
        mutationFlushTimer = setTimeout(flushMutations, 500);
      }
    });
    if (document.body) {
      mutationObserver.observe(document.body, { childList: true, subtree: true });
    } else {
      document.addEventListener('DOMContentLoaded', function() {
        if (document.body) {
          mutationObserver.observe(document.body, { childList: true, subtree: true });
        }
      });
    }
  }

  // --- SPA navigation ---
  var origPushState = history.pushState;
  var origReplaceState = history.replaceState;
  history.pushState = function() {
    origPushState.apply(this, arguments);
    send('browser_navigation', { type: 'push', url: window.location.href });
  };
  history.replaceState = function() {
    origReplaceState.apply(this, arguments);
    send('browser_navigation', { type: 'replace', url: window.location.href });
  };
  window.addEventListener('popstate', function() {
    send('browser_navigation', { type: 'pop', url: window.location.href });
  });

  // --- Page visibility ---
  document.addEventListener('visibilitychange', function() {
    send('browser_visibility', { hidden: document.hidden });
  });

  // --- Scroll (throttled) ---
  var lastScrollTime = 0;
  window.addEventListener('scroll', function() {
    var now = Date.now();
    if (now - lastScrollTime > 200) {
      lastScrollTime = now;
      send('browser_scroll', { scrollX: window.scrollX, scrollY: window.scrollY });
    }
  }, { passive: true });

  // Start connection
  connect();
  console.log('[DevRecorder] \\u{1F534} Recording active');
})();
</script>`;
}
//# sourceMappingURL=injectedScript.js.map