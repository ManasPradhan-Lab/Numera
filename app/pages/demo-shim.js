// Numera online demo (GitHub Pages). There is no server here: every /api call is answered from
// demo-data.json, recorded from the real app on the demo company by scripts/pages.mjs.
// Changes are not saved: anything that would write answers with a note instead.
(function () {
  var real = window.fetch.bind(window);
  var dataUrl = new URL('demo-data.json', document.currentScript ? document.currentScript.src : location.href).href;
  var data = real(dataUrl).then(function (r) { return r.json(); }).catch(function () { return {}; });
  var byPath = data.then(function (d) { var m = {}; Object.keys(d).forEach(function (k) { var p = k.split('?')[0]; if (!(p in m)) m[p] = d[k]; }); return m; });
  var NOTE = 'This is the online demo with sample data: changes are not saved. Use Numera on the Mac to save.';
  function json(body, status) { return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status: status || 200, headers: { 'content-type': 'application/json' } }); }
  var shown = 0;
  function tell() {
    var now = Date.now(); if (now - shown < 4000) return; shown = now;
    var t = document.createElement('div'); t.className = 'nm-demo-toast'; t.textContent = NOTE; document.body.appendChild(t);
    setTimeout(function () { t.remove(); }, 4000);
  }
  window.NUMERA_DEMO = true;
  window.fetch = function (input, init) {
    var url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    var u = new URL(url, location.href);
    var path = u.pathname.replace(/^.*?(\/api\/)/, '/api/');
    if (u.origin !== location.origin || path.indexOf('/api/') !== 0) return real(input, init);
    var method = ((init && init.method) || (typeof input === 'object' && input.method) || 'GET').toUpperCase();
    if (method === 'GET' || method === 'HEAD') {
      var key = path + u.search;
      return data.then(function (d) {
        if (key in d) return json(d[key]);
        return byPath.then(function (m) { return path in m ? json(m[path]) : json({ error: 'Not in the online demo' }, 404); });
      });
    }
    if (/^\/api\/auth\/(login|logout)/.test(path)) return Promise.resolve(json({ ok: true, user: { email: 'owner@numera.ai', name: 'Rajesh Sharma' } }));
    if (/^\/api\/(phone\/|push|client-error|telemetry)/.test(path)) return Promise.resolve(json({ ok: true }));
    tell();
    return Promise.resolve(json({ error: NOTE, message: NOTE }, 403));
  };
  var css = document.createElement('style');
  css.textContent = '.nm-demo-flag{position:fixed;right:10px;bottom:34px;z-index:99999;background:#B45309;color:#fff;font:600 12px/1.2 system-ui,sans-serif;padding:6px 10px;border-radius:99px;opacity:.92;pointer-events:none}' +
    '.nm-demo-toast{position:fixed;left:50%;top:14px;transform:translateX(-50%);z-index:100000;background:#10212F;color:#fff;font:14px/1.4 system-ui,sans-serif;padding:10px 16px;border-radius:8px;max-width:90vw;box-shadow:0 6px 20px rgba(0,0,0,.25)}' +
    '@media (max-width:640px){.nm-demo-flag{bottom:auto;top:6px;right:6px;font-size:11px}}';
  document.head.appendChild(css);
  addEventListener('DOMContentLoaded', function () { var f = document.createElement('div'); f.className = 'nm-demo-flag'; f.textContent = 'Online demo · sample data'; document.body.appendChild(f); });
})();
