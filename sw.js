/* Keeps a full copy of the planner on this device so it opens with no internet.
   The saved copy always opens first. When there is a connection, a newer version is fetched in the background
   and the page offers to reload. Family details never pass through here: they stay in the page's own storage. */
'use strict';
var CACHE = 'trip-planner';
var PAGE = './';
var FILES = [PAGE, 'figtree.woff2', 'jost.woff2', 'besley.woff2', 'caslon-400.woff2', 'caslon-700.woff2', 'site.webmanifest', 'favicon.ico', 'icon-yellow-32.png', 'icon-yellow-180.png', 'icon-yellow-192.png'];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    return c.addAll(FILES.map(function (f) { return new Request(f, { cache: 'reload' }); }));
  }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) { e.waitUntil(self.clients.claim()); });

/* Fetch the page again and keep it only if it is a complete planner that differs from the saved one. */
var checking = null;
function check() {
  if (!checking) checking = caches.open(CACHE).then(function (c) {
    return Promise.all([fetch(PAGE, { cache: 'no-cache' }), c.match(PAGE)]).then(function (r) {
      var fresh = r[0], saved = r[1], copy = fresh.clone();
      if (!fresh.ok || fresh.redirected) return;
      return Promise.all([fresh.text(), saved ? saved.text() : '']).then(function (t) {
        if (t[0] === t[1] || t[0].indexOf('familyTripPlannerV12') < 0 || !/<\/html>\s*$/.test(t[0])) return;
        return c.put(PAGE, copy).then(function () { return self.clients.matchAll({ type: 'window' }); }).then(function (all) {
          all.forEach(function (w) { w.postMessage('updated'); });
        });
      });
    });
  }).catch(function () {}).then(function () { checking = null; });
  return checking;
}

self.addEventListener('message', function (e) { if (e.data === 'check') e.waitUntil(check()); });

self.addEventListener('fetch', function (e) {
  var u = new URL(e.request.url), scope = new URL(self.registration.scope);
  if (e.request.method !== 'GET' || u.origin !== scope.origin || u.pathname.indexOf(scope.pathname) !== 0) return;
  var page = u.pathname === scope.pathname || u.pathname === scope.pathname + 'index.html';
  if (page) e.waitUntil(check());
  e.respondWith(caches.open(CACHE).then(function (c) {
    return c.match(page ? PAGE : e.request, { ignoreSearch: true });
  }).then(function (hit) {
    if (hit) return hit;
    return fetch(e.request).then(function (r) {
      if (r.ok && /\/story\/[0-9a-f]+\.bin$/.test(u.pathname)) { var copy = r.clone(); e.waitUntil(caches.open(CACHE).then(function (c) { return c.put(e.request, copy); })); }
      return r;
    });
  }));
});
