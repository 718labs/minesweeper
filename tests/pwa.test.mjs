import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
const root = new URL("../", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");
test("manifest is installable-shaped", () => {
  const m = JSON.parse(read("manifest.webmanifest"));
  assert.equal(m.name, "Minefield");
  assert.equal(m.short_name, "Minefield");
  assert.equal(m.display, "standalone");
  assert.equal(m.start_url, ".");
  assert.equal(m.scope, ".");
  assert.ok(m.name && m.short_name && m.theme_color && m.background_color);
  const sizes = m.icons.map((i) => i.sizes + ":" + i.purpose);
  assert.ok(sizes.includes("192x192:any"));
  assert.ok(sizes.includes("512x512:any"));
  assert.ok(sizes.includes("512x512:maskable"));
  for (const icon of m.icons) assert.ok(existsSync(new URL(icon.src.replace("./",""), root)), icon.src);
});
test("service worker + index wiring", () => {
  const sw = read("sw.js");
  assert.match(sw, /skipWaiting/); assert.match(sw, /clients\.claim/);
  assert.match(sw, /caches\.delete/); assert.match(sw, /navigate/);
  const idx = read("index.html");
  assert.match(idx, /rel="manifest"/);
  assert.match(idx, /apple-mobile-web-app-capable/);
  assert.match(idx, /mobile-web-app-capable/);
});

test("rules include install instructions", () => {
  const rules = read("index.html");
  assert.match(rules, /Install on your phone/);
  assert.match(rules, /Add to Home Screen/);
  assert.match(rules, /works offline/);
});
