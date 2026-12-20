import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import { readFile } from "node:fs/promises";
import sharp from "sharp";

const source = await readFile(new URL("../packages/ui/pwa/sw.js", import.meta.url), "utf8");
function worker({ online = true, oldNames = [], failInstall = false } = {}) {
  const listeners = {};
  const stored = new Map([["/offline.html", new Response("offline page")]]);
  const deleted = [];
  let claimed = false, skipped = false, requests = 0;
  const self = {
    location: { origin: "https://irsspl.test" },
    clients: { claim: async () => { claimed = true; } },
    skipWaiting: () => { skipped = true; },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  const cache = {
    match: async key => stored.get(key)?.clone(),
    addAll: async urls => { if (failInstall) throw new Error("offline during install"); urls.forEach(url => stored.set(url, new Response(url))); },
  };
  vm.runInNewContext(source, {
    self, URL, Response,
    caches: { open: async () => cache, keys: async () => oldNames, delete: async key => { deleted.push(key); return true; } },
    fetch: async () => { requests++; if (!online) throw new Error("offline"); return new Response("network"); },
  });
  return {
    stored, deleted, get claimed() { return claimed; }, get skipped() { return skipped; },
    get requests() { return requests; },
    lifecycle: type => { let done; listeners[type]({ waitUntil: promise => { done = promise; } }); return done; },
    message: data => listeners.message({ data }),
    request: (path, options = {}) => {
      let result;
      listeners.fetch({
        request: { url: new URL(path, self.location.origin).href, method: "GET", mode: "cors", headers: new Headers(), ...options },
        respondWith: promise => { result = promise; },
      });
      return result;
    },
  };
}
test("offline navigations receive the dedicated offline document", async () => {
  const w = worker({ online: false });
  assert.equal(await (await w.request("/student", { mode: "navigate" })).text(), "offline page");
});
test("normal page navigations remain fresh and are never stored", async () => {
  const w = worker();
  assert.equal(await (await w.request("/admin", { mode: "navigate" })).text(), "network");
  assert.deepEqual([...w.stored.keys()], ["/offline.html"]);
});
test("API, auth, POST, authenticated, external and RSC requests bypass caching", () => {
  const w = worker({ online: false });
  for (const [path, options] of [
    ["/api/users", {}], ["/auth/callback", {}], ["/submit", { method: "POST" }],
    ["/profile", { headers: new Headers({ authorization: "test" }) }],
    ["/student?_rsc=123", {}], ["/student", { headers: new Headers({ RSC: "1" }) }],
    ["https://other.test/icon.png", {}],
  ]) assert.equal(w.request(path, options), undefined);
  assert.equal(w.requests, 0);
});
test("missing JavaScript and media never receive HTML fallback", () => {
  const w = worker({ online: false });
  for (const path of ["/_next/static/chunk.js", "/assets/app.js", "/video.mp4", "/portrait.png"]) {
    assert.equal(w.request(path), undefined);
  }
});
test("install caches only the fixed offline shell and does not force an update", async () => {
  const w = worker();
  await w.lifecycle("install");
  assert.equal(w.stored.size, 5);
  assert.equal(w.stored.has("/"), false);
  assert.equal(w.skipped, false);
});
test("failed precaching rejects installation instead of activating a broken worker", async () => {
  const w = worker({ failInstall: true });
  await assert.rejects(w.lifecycle("install"), /offline/);
});
test("activation deletes old IRSSPL caches and preserves unrelated caches", async () => {
  const w = worker({ oldNames: ["irsspl-pwa-shell-v1", "irsspl-student-pwa-v1", "unrelated", "irsspl-offline-v3"] });
  await w.lifecycle("activate");
  assert.deepEqual(w.deleted, ["irsspl-pwa-shell-v1", "irsspl-student-pwa-v1"]);
  assert.equal(w.claimed, true);
});
test("updates activate only after an explicit update message", () => {
  const w = worker();
  w.message({ type: "IGNORE" });
  assert.equal(w.skipped, false);
  w.message({ type: "SKIP_WAITING" });
  assert.equal(w.skipped, true);
});
test("preloaded icons are available offline", async () => {
  const w = worker({ online: false });
  await w.lifecycle("install");
  assert.equal(await (await w.request("/pwa/icon-192.png")).text(), "/pwa/icon-192.png");
});
test("missing fallback produces a useful 503 response", async () => {
  const w = worker({ online: false });
  w.stored.clear();
  assert.equal((await w.request("/", { mode: "navigate" })).status, 503);
});
test("every app has matching worker assets and valid install icons", async () => {
  for (const base of ["apps/public/public", "apps/student/public", "apps/coach/public", "apps/admin/public", "apps/superadmin/public", "public"]) {
    const manifest = JSON.parse(await readFile(new URL("../" + base + "/manifest.webmanifest", import.meta.url), "utf8"));
    assert.equal(manifest.theme_color, "#101012");
    assert.equal(manifest.display, "standalone");
    assert.equal(manifest.orientation, "any");
    assert.equal(manifest.scope, "/");
    assert.equal(manifest.id, "/");
    assert.equal(await readFile(new URL("../" + base + "/sw.js", import.meta.url), "utf8"), source);
    assert.equal(await readFile(new URL("../" + base + "/offline.html", import.meta.url), "utf8"),
      await readFile(new URL("../packages/ui/pwa/offline.html", import.meta.url), "utf8"));
    for (const icon of manifest.icons) {
      const metadata = await sharp(await readFile(new URL("../" + base + icon.src, import.meta.url))).metadata();
      assert.equal(metadata.width + "x" + metadata.height, icon.sizes);
      assert.equal(metadata.format, "png");
    }
  }
});

