"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createScreenService, MAX_IMAGE_BYTES, LIST_TTL_MS } = require("./screen-capture");

function image(bytesByQuality = { 80: 1000 }, empty = false) {
  return { isEmpty: () => empty, toDataURL: () => "data:image/png;base64,AAAA", getSize: () => ({ width: 1920, height: 1080 }),
    toJPEG: quality => Buffer.alloc(bytesByQuality[quality] === undefined ? 5_000_000 : bytesByQuality[quality], 1) };
}
function fakes(sources, extra = {}) {
  let time = 1_000_000;
  const calls = [];
  const capturer = { getSources: async options => { calls.push(options); return sources; } };
  const service = createScreenService({ desktopCapturer: capturer, systemPreferences: extra.prefs, platform: extra.platform || "win32", now: () => time });
  return { service, calls, advance: ms => { time += ms; } };
}

test("lists screens and windows with thumbnails and skips empty or oddly named sources", async () => {
  const { service } = fakes([
    { id: "screen:0:0", name: "Entire screen", thumbnail: image() },
    { id: "window:123:0", name: "Notes", thumbnail: image() },
    { id: "window:9:0", name: "Minimised", thumbnail: image({}, true) },
    { id: "evil", name: "x", thumbnail: image() }
  ]);
  const result = await service.list();
  assert.equal(result.ok, true);
  assert.deepEqual(result.sources.map(item => [item.id, item.kind]), [["screen:0:0", "screen"], ["window:123:0", "window"]]);
});

test("only a source from the latest list can be captured", async () => {
  const sources = [{ id: "screen:0:0", name: "Entire screen", thumbnail: image() }];
  const { service } = fakes(sources);
  assert.equal((await service.capture("screen:0:0")).error, "expired", "nothing listed yet");
  await service.list();
  assert.equal((await service.capture("window:5:0")).error, "expired", "id was never offered");
  assert.equal((await service.capture("../../etc")).error, "expired");
  const result = await service.capture("screen:0:0");
  assert.equal(result.ok, true);
  assert.match(result.dataUrl, /^data:image\/jpeg;base64,/);
});

test("a stale list expires and captures are rate limited", async () => {
  const sources = [{ id: "screen:0:0", name: "Entire screen", thumbnail: image() }];
  const { service, advance } = fakes(sources);
  await service.list();
  assert.equal((await service.capture("screen:0:0")).ok, true);
  assert.equal((await service.capture("screen:0:0")).error, "too-fast");
  advance(2000);
  assert.equal((await service.capture("screen:0:0")).ok, true);
  advance(LIST_TTL_MS + 1);
  assert.equal((await service.capture("screen:0:0")).error, "expired");
});

test("large screenshots are recompressed and oversized ones are refused", async () => {
  const mid = [{ id: "screen:0:0", name: "Entire screen", thumbnail: image({ 80: MAX_IMAGE_BYTES + 1, 66: 900_000 }) }];
  const a = fakes(mid);
  await a.service.list();
  assert.equal((await a.service.capture("screen:0:0")).ok, true);
  const huge = [{ id: "screen:0:0", name: "Entire screen", thumbnail: image({}) }];
  const b = fakes(huge);
  await b.service.list();
  assert.equal((await b.service.capture("screen:0:0")).error, "too-large");
});

test("macOS reports a missing screen recording permission instead of an empty list", async () => {
  const { service } = fakes([], { platform: "darwin", prefs: { getMediaAccessStatus: () => "denied" } });
  assert.deepEqual(await service.list(), { ok: false, error: "permission" });
});

test("a live session captures only the chosen source, survives the list expiring, and stops on request", async () => {
  const sources = [{ id: "screen:0:0", name: "Entire screen", thumbnail: image() }, { id: "window:7:0", name: "Notes", thumbnail: image() }];
  const { service, advance } = fakes(sources);
  assert.equal((await service.snapshot()).error, "no-session");
  assert.equal(service.start("window:7:0").error, "expired", "must be picked from a list first");
  await service.list();
  assert.equal(service.start("window:99:0").error, "expired");
  assert.deepEqual(service.start("window:7:0"), { ok: true, name: "Notes" });
  assert.deepEqual(service.status(), { ok: true, active: true, name: "Notes" });
  advance(LIST_TTL_MS + 5000);
  const shot = await service.snapshot();
  assert.equal(shot.ok, true);
  assert.equal(shot.name, "Notes");
  assert.equal((await service.snapshot()).error, "too-fast");
  assert.deepEqual(service.stop(), { ok: true });
  assert.equal(service.status().active, false);
  advance(2000);
  assert.equal((await service.snapshot()).error, "no-session");
});

test("a live session ends by itself when the shared window disappears", async () => {
  const sources = [{ id: "window:7:0", name: "Notes", thumbnail: image() }];
  const { service, advance } = fakes(sources);
  await service.list();
  service.start("window:7:0");
  sources.length = 0;
  advance(2000);
  assert.equal((await service.snapshot()).error, "gone");
  assert.equal(service.status().active, false);
});
