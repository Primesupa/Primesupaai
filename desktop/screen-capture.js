"use strict";

// Screen snapshots for "look at my screen". The page can only ever receive an image the user
// picked from a list the app itself produced, and nothing here writes to disk.
const LIST_TTL_MS = 2 * 60 * 1000;
const MIN_GAP_MS = 1500;
const MAX_SOURCES = 30;
const MAX_IMAGE_BYTES = 2_200_000; // stays under the website's 3 MB attachment limit
const QUALITIES = [80, 66, 52, 40];
const SOURCE_ID = /^(screen|window):\d+:\d+$/;

function createScreenService({ desktopCapturer, systemPreferences, platform, now = Date.now }) {
  let allowed = new Map();
  let allowedAt = 0;
  let lastCaptureAt = 0;
  let session = null;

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
      items.push({ id: source.id, name: String(source.name).slice(0, 120), kind: source.id.startsWith("screen:") ? "screen" : "window", thumbnail: source.thumbnail.toDataURL() });
    }
    return { ok: true, sources: items };
  }

  async function grab(id, name) {
    if (now() - lastCaptureAt < MIN_GAP_MS) return { ok: false, error: "too-fast" };
    lastCaptureAt = now();
    if (permissionProblem()) return { ok: false, error: "permission" };
    // Ask only for the kind that was chosen, so an unrelated window cannot make the capture fail.
    const types = id.startsWith("screen:") ? ["screen"] : ["window"];
    let sources;
    let failure = null;
    for (const thumbnailSize of [{ width: 1920, height: 1200 }, { width: 1280, height: 800 }]) {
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
    for (const quality of QUALITIES) {
      const jpeg = source.thumbnail.toJPEG(quality);
      if (jpeg.length <= MAX_IMAGE_BYTES || quality === QUALITIES[QUALITIES.length - 1]) {
        if (jpeg.length > MAX_IMAGE_BYTES) return { ok: false, error: "too-large" };
        return { ok: true, name, width: size.width, height: size.height, dataUrl: "data:image/jpeg;base64," + jpeg.toString("base64") };
      }
    }
    return { ok: false, error: "too-large" };
  }

  async function capture(id) {
    const wanted = String(id || "");
    if (!SOURCE_ID.test(wanted) || !allowed.has(wanted) || now() - allowedAt > LIST_TTL_MS) return { ok: false, error: "expired" };
    return grab(wanted, allowed.get(wanted));
  }

  // Live session: the user picks one screen or window, and the app then grabs a fresh image of just that
  // source each time a message is sent. Nothing is captured in between, and nothing is written to disk.
  function start(id) {
    const wanted = String(id || "");
    if (!SOURCE_ID.test(wanted) || !allowed.has(wanted) || now() - allowedAt > LIST_TTL_MS) return { ok: false, error: "expired" };
    session = { id: wanted, name: allowed.get(wanted) };
    return { ok: true, name: session.name };
  }

  function stop() {
    session = null;
    return { ok: true };
  }

  function status() {
    return session ? { ok: true, active: true, name: session.name } : { ok: true, active: false };
  }

  async function snapshot() {
    if (!session) return { ok: false, error: "no-session" };
    const current = session;
    const result = await grab(current.id, current.name);
    if (!result.ok && (result.error === "gone" || result.error === "permission")) session = null;
    return result;
  }

  return { list, capture, start, stop, status, snapshot };
}

module.exports = { createScreenService, SOURCE_ID, MAX_IMAGE_BYTES, LIST_TTL_MS, MIN_GAP_MS };
