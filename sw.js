// gt phone service worker: keeps the page openable offline and shows push alerts. A push carries only a kind;
// the words are fixed here, so nothing a push says is ever drawn.
"use strict";
const CACHE = "gt-phone-v1";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png"];
const TEXT = { "needs-you": "A session is waiting for you", "failed": "A session failed", "finished": "A session finished",
  "stuck": "A session looks stuck", "cap": "Usage or context is high", "idle": "A session is idle",
  "notice": "Your Mac has a notification", "test": "Push alerts are working", "reply": "A session replied" };

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: "reload" })))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith("gt-phone-") && k !== CACHE).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});
// Network first, so a published update is seen at once; the copy is used only when there is no network. Only this
// site's own files: GitHub API calls are never touched or kept.
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== self.location.origin || !u.pathname.startsWith(new URL("./", self.location).pathname)) return;
  e.respondWith(fetch(e.request).then(r => {
    if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(u.pathname, copy)); }
    return r;
  }).catch(() => caches.match(u.pathname, { ignoreSearch: true }).then(hit => hit || caches.match("./"))));
});
self.addEventListener("push", e => {
  let kind = "";
  try { kind = String(e.data.json().k); } catch (err) { kind = ""; }
  const body = Object.prototype.hasOwnProperty.call(TEXT, kind) ? TEXT[kind] : "Something changed on your Mac";
  // An open page is told only that a push came (no kind, no words), so it fetches the sealed feed at once.
  const tell = self.clients.matchAll({ type: "window", includeUncontrolled: true })
    .then(list => { for (const c of list) c.postMessage({ gt: "push" }); }).catch(() => {});
  e.waitUntil(Promise.all([
    self.registration.showNotification("gt", { body: body, icon: "icon-192.png", badge: "icon-192.png", tag: "gt-" + kind, renotify: true }),
    tell]));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(list => {
    for (const c of list) if ("focus" in c) return c.focus();
    return self.clients.openWindow("./");
  }));
});
