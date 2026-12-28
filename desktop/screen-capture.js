"use strict";

// Screen snapshots for "look at my screen". The page can only ever receive an image the user
// picked from a list the app itself produced, and nothing here writes to disk.
const LIST_TTL_MS = 2 * 60 * 1000;
const MIN_GAP_MS = 200;
const MAX_LIVE_FRAME_BYTES = 90 * 1024;
const LIVE_QUALITIES = [60, 45, 32, 22];
const MAX_SOURCES = 30;
const MAX_IMAGE_BYTES = 2_200_000; // stays under the website's 3 MB attachment limit
const QUALITIES = [80, 66, 52, 40];
const SOURCE_ID = /^(screen|window):\d+:\d+$/;

function createScreenService({ desktopCapturer, systemPreferences, platform, now = Date.now }) {
  let allowed = new Map();
  let allowedAt = 0;
  let lastCaptureAt = 0;
  let session = null;
  let frameSeq = 0;

  function detailOf(error) {
    // Only the engine's short reason (never any screen content), so a failure can be diagnosed.
    return String((error && error.message) || error || "").replace(/\s+/g, " ").slice(0, 90);
  }

  function permissionProblem() {
    if (platform !== "darwin" || !systemPreferences || typeof systemPreferences.getMediaAccessStatus !== "function") return false;
    return systemPreferences.getMediaAccessStatus("screen") !== "granted";
  }

  async function list() {
    if (permissionProblem()) return { ok: false, error: "permission" };
    let sources;
    try {
      sources = await desktopCapturer.getSources({ types: ["screen", "window"], thumbnailSize: { width: 360, height: 225 }, fetchWindowIcons: false });
    } catch (first) {
      // One window that cannot be read should not stop the whole list: fall back to whole screens.
      try {
        sources = await desktopCapturer.getSources({ types: ["screen"], thumbnailSize: { width: 360, height: 225 }, fetchWindowIcons: false });
      } catch {
        return { ok: false, error: "unavailable", detail: detailOf(first) };
      }
    }
    allowed = new Map();
    allowedAt = now();
    const items = [];
    for (const source of sources) {
      if (items.length >= MAX_SOURCES) break;
      if (!SOURCE_ID.test(String(source.id)) || !source.name || source.thumbnail.isEmpty()) continue;
      allowed.set(source.id, source.name);
      items.push({ id: source.id, name: String(source.name).slice(0, 120), kind: source.id.startsWith("screen:") ? "screen" : "window", displayId: source.display_id ? String(source.display_id) : null, thumbnail: source.thumbnail.toDataURL() });
    }
    return { ok: true, sources: items };
  }

  async function grab(id, name, live = false) {
    if (now() - lastCaptureAt < MIN_GAP_MS) return { ok: false, error: "too-fast" };
    lastCaptureAt = now();
    if (permissionProblem()) return { ok: false, error: "permission" };
    // Ask only for the kind that was chosen, so an unrelated window cannot make the capture fail.
    const types = id.startsWith("screen:") ? ["screen"] : ["window"];
    let sources;
    let failure = null;
    const thumbnailSizes = live ? [{ width: 768, height: 432 }] : [{ width: 1920, height: 1200 }, { width: 1280, height: 800 }];
    for (const thumbnailSize of thumbnailSizes) {
      try {
        sources = await desktopCapturer.getSources({ types, thumbnailSize, fetchWindowIcons: false });
        failure = null;
        break;
      } catch (error) {
        failure = error;
      }
    }
    if (failure) return { ok: false, error: "unavailable", detail: detailOf(failure) };
    const source = sources.find(item => item.id === id);
    if (!source || source.thumbnail.isEmpty()) return { ok: false, error: "gone" };
    const size = source.thumbnail.getSize();
    const qualities = live ? LIVE_QUALITIES : QUALITIES;
    const maxBytes = live ? MAX_LIVE_FRAME_BYTES : MAX_IMAGE_BYTES;
    for (const quality of qualities) {
      const jpeg = source.thumbnail.toJPEG(quality);
      if (jpeg.length <= maxBytes || quality === qualities[qualities.length - 1]) {
        if (jpeg.length > maxBytes) return { ok: false, error: "too-large" };
        frameSeq += 1;
        return { ok: true, seq: frameSeq, capturedAt: now(), name, width: size.width, height: size.height, dataUrl: "data:image/jpeg;base64," + jpeg.toString("base64"), ...(live ? { live: true } : {}) };
      }
    }
    return { ok: false, error: "too-large" };
  }

  async function capture(id) {
    const wanted = String(id || "");
    if (!SOURCE_ID.test(wanted) || !allowed.has(wanted) || now() - allowedAt > LIST_TTL_MS) return { ok: false, error: "expired" };
    return grab(wanted, allowed.get(wanted));
  }

  // Live Vision captures only the explicitly selected source at 1 FPS with small JPEG frames.
  // Frames remain in memory and are sent directly from the desktop client to the Live API.
  function start(id) {
    const wanted = String(id || "");
    if (!SOURCE_ID.test(wanted) || !allowed.has(wanted) || now() - allowedAt > LIST_TTL_MS) return { ok: false, error: "expired" };
    const kind = wanted.startsWith("window:") ? "window" : "screen";
    const nativeWindowHandle = kind === "window" ? Number(wanted.split(":")[1]) : null;
    session = { id: wanted, name: allowed.get(wanted), kind, nativeWindowHandle };
    return { ok: true, name: session.name, kind, nativeWindowHandle };
  }

  function stop() {
    session = null;
    return { ok: true };
  }

  function status() {
    return session ? { ok: true, active: true, name: session.name, kind: session.kind, nativeWindowHandle: session.nativeWindowHandle } : { ok: true, active: false };
  }

  async function snapshot() {
    if (!session) return { ok: false, error: "no-session" };
    const current = session;
    const result = await grab(current.id, current.name);
    if (!result.ok && (result.error === "gone" || result.error === "permission")) session = null;
    return result;
  }

  async function snapshotLive() {
    if (!session) return { ok: false, error: "no-session" };
    const current = session;
    const result = await grab(current.id, current.name, true);
    if (!result.ok && (result.error === "gone" || result.error === "permission")) session = null;
    return result;
  }

  // A small grayscale grid of the selected source, kept in memory only, used to check whether an action really changed the screen.
  async function sampleGrid(width = 320, height = 180) {
    if (!session) return { ok: false, error: "no-session" };
    if (permissionProblem()) return { ok: false, error: "permission" };
    const types = session.id.startsWith("screen:") ? ["screen"] : ["window"];
    let sources;
    try { sources = await desktopCapturer.getSources({ types, thumbnailSize: { width, height }, fetchWindowIcons: false }); } catch { return { ok: false, error: "unavailable" }; }
    const source = sources.find(item => item.id === session.id);
    if (!source || source.thumbnail.isEmpty()) return { ok: false, error: "gone" };
    const size = source.thumbnail.getSize();
    const bitmap = source.thumbnail.toBitmap();
    if (!bitmap || bitmap.length < size.width * size.height * 4) return { ok: false, error: "unavailable" };
    const luma = new Uint8Array(size.width * size.height);
    for (let i = 0, j = 0; i < luma.length; i++, j += 4) luma[i] = (bitmap[j + 2] * 299 + bitmap[j + 1] * 587 + bitmap[j] * 114) / 1000;
    frameSeq += 1;
    return { ok: true, seq: frameSeq, capturedAt: now(), width: size.width, height: size.height, luma };
  }

  return { list, capture, start, stop, status, snapshot, snapshotLive, sampleGrid };
}

module.exports = { createScreenService, SOURCE_ID, MAX_IMAGE_BYTES, MAX_LIVE_FRAME_BYTES, LIST_TTL_MS, MIN_GAP_MS };
