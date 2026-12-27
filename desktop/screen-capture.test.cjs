"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const { createScreenService, MAX_IMAGE_BYTES, MAX_LIVE_FRAME_BYTES, LIST_TTL_MS } = require("./screen-capture");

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
    { id: "screen:0:0", name: "Entire screen", display_id: "42", thumbnail: image() },
    { id: "window:123:0", name: "Notes", display_id: "42", thumbnail: image() },
    { id: "window:9:0", name: "Minimised", thumbnail: image({}, true) },
    { id: "evil", name: "x", thumbnail: image() }
  ]);
  const result = await service.list();
  assert.equal(result.ok, true);
  assert.deepEqual(result.sources.map(item => [item.id, item.kind, item.displayId]), [["screen:0:0", "screen", "42"], ["window:123:0", "window", "42"]]);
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
  assert.deepEqual(service.start("window:7:0"), { ok: true, name: "Notes", kind: "window", nativeWindowHandle: 7 });
  assert.deepEqual(service.status(), { ok: true, active: true, name: "Notes", kind: "window", nativeWindowHandle: 7 });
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

test("a capture only asks the system for the kind of source that was chosen", async () => {
  const sources = [{ id: "screen:0:0", name: "Entire screen", thumbnail: image() }, { id: "window:7:0", name: "Notes", thumbnail: image() }];
  const { service, calls, advance } = fakes(sources);
  await service.list();
  calls.length = 0;
  assert.equal((await service.capture("window:7:0")).ok, true);
  assert.deepEqual(calls[0].types, ["window"]);
  advance(2000);
  assert.equal((await service.capture("screen:0:0")).ok, true);
  assert.deepEqual(calls[1].types, ["screen"]);
});

test("one unreadable window does not break listing or capturing, and failures carry a short reason", async () => {
  const good = [{ id: "screen:0:0", name: "Entire screen", thumbnail: image() }];
  let mode = "listFails";
  const capturer = { getSources: async options => {
    if (mode === "listFails" && options.types.includes("window")) throw new Error("Failed to get sources");
    if (mode === "allFail") throw new Error("Could not start capture\nfor this display");
    if (mode === "bigFails" && options.thumbnailSize.width > 1300) throw new Error("too big");
    return good;
  } };
  const { createScreenService: make } = require("./screen-capture");
  let time = 5_000_000;
  const service = make({ desktopCapturer: capturer, platform: "win32", now: () => time });
  const listed = await service.list();
  assert.equal(listed.ok, true, "falls back to whole screens");
  mode = "bigFails";
  assert.equal((await service.capture("screen:0:0")).ok, true, "retries at a smaller size");
  time += 2000;
  mode = "allFail";
  const failed = await service.capture("screen:0:0");
  assert.equal(failed.error, "unavailable");
  assert.equal(failed.detail, "Could not start capture for this display");
});

test("Live Vision snapshots are capped at 90 KiB, use a 640x360 thumbnail and enforce a short minimum gap between frames",async()=>{
 const sources=[{id:"window:7:0",name:"Notes",thumbnail:image({60:MAX_LIVE_FRAME_BYTES+100,45:40_000})}];
 const {service,calls,advance}=fakes(sources);
 await service.list();service.start("window:7:0");
 const first=await service.snapshotLive();
 assert.equal(first.ok,true);assert.equal(first.live,true);
 assert.ok(Buffer.from(first.dataUrl.split(",")[1],"base64").length<=MAX_LIVE_FRAME_BYTES);
 assert.deepEqual(calls.at(-1).thumbnailSize,{width:640,height:360});
 assert.equal((await service.snapshotLive()).error,"too-fast");
 advance(300);
 assert.equal((await service.snapshotLive()).ok,true);
});
