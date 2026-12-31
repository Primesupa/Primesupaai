"use strict";
// Image Studio tools: Markup, Comment, Remove BG, Erase, Resize, zoom, share and the "Describe edits" composer.
// Every tool works on the visible canvas and commits through window.PrimesupaStudio (app.js), so undo, redo, reset, download and attach all keep working.
(function () {
  const studio = document.getElementById("imageStudio");
  const api = () => window.PrimesupaStudio;
  if (!studio) return;
  const $ = id => document.getElementById(id);
  const canvas = $("imageCanvas"), overlay = $("studioOverlay"), wrap = $("studioCanvasWrap"), pinsLayer = $("studioPins"), viewport = $("studioViewport");
  const toast = (text, type) => { try { if (window.PrimesupaToast) window.PrimesupaToast.show(text, { type: type || "info" }); } catch { /* toast is optional */ } };
  const reduced = () => window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- popovers: only one open at a time, closed by clicking elsewhere or Esc ----
  const popovers = [
    { panel: $("studioModeMenu"), button: $("studioModeBtn") }, { panel: $("studioFitMenu"), button: $("studioFitBtn") },
    { panel: $("studioAdjust"), button: $("studioAdjustBtn") }, { panel: $("studioResize"), button: null }, { panel: $("studioCommentBox"), button: null }
  ];
  function closePopovers(except) {
    for (const p of popovers) {
      if (p.panel === except) continue;
      p.panel.hidden = true;
      if (p.button) p.button.setAttribute("aria-expanded", "false");
    }
    if (except !== $("studioResize")) { if (tool === "resize") tool = ""; setPressed("resize", false); }
  }
  function openPopover(panel) {
    closePopovers(panel);
    panel.hidden = false;
    const p = popovers.find(x => x.panel === panel); if (p && p.button) p.button.setAttribute("aria-expanded", "true");
  }
  function toggle(panel) { if (panel.hidden) openPopover(panel); else closePopovers(); }
  $("studioModeBtn").addEventListener("click", () => toggle($("studioModeMenu")));
  $("studioFitBtn").addEventListener("click", () => toggle($("studioFitMenu")));
  $("studioAdjustBtn").addEventListener("click", () => toggle($("studioAdjust")));
  studio.addEventListener("pointerdown", event => {
    if (event.target.closest(".studio-popover, .studio-pill, #studioAdjustBtn, .studio-tool, .studio-pin")) return;
    if (event.target === overlay && tool === "comment") return; // placing a pin opens its own box
    closePopovers();
  });
  document.addEventListener("keydown", event => {
    if (event.key !== "Escape" || studio.hidden) return;
    if (popovers.some(p => !p.panel.hidden)) { event.preventDefault(); event.stopImmediatePropagation(); closePopovers(); }
  }, true);
  $("imageStudioOpenFile").addEventListener("click", closePopovers);
  $("studioComposerPlus").addEventListener("click", () => $("imageStudioOpenFile").click());

  // ---- zoom (the Fit menu) ----
  let zoom = "fit";
  function applyZoom() {
    if (!canvas.width) return;
    const fit = zoom === "fit";
    wrap.dataset.zoom = fit ? "fit" : "custom";
    canvas.style.width = fit ? "" : Math.round(canvas.width * zoom) + "px";
    canvas.style.height = fit ? "" : Math.round(canvas.height * zoom) + "px";
    $("studioFitLabel").textContent = fit ? "Fit" : Math.round(zoom * 100) + "%";
    for (const item of $("studioFitMenu").querySelectorAll("[data-zoom]")) item.setAttribute("aria-checked", String(item.dataset.zoom === (fit ? "fit" : String(zoom))));
  }
  $("studioFitMenu").addEventListener("click", event => {
    const item = event.target.closest("[data-zoom]"); if (!item) return;
    zoom = item.dataset.zoom === "fit" ? "fit" : Number(item.dataset.zoom); applyZoom(); closePopovers();
  });
  // the canvas's own size changes whenever an edit is committed
  new MutationObserver(() => { syncOverlay(); applyZoom(); }).observe(canvas, { attributes: true, attributeFilter: ["width", "height"] });

  // ---- tool state ----
  let tool = "";
  function setPressed(name, on) { const b = studio.querySelector('.studio-tool[data-tool="' + name + '"]'); if (b) b.setAttribute("aria-pressed", String(on)); }
  function setTool(next) {
    tool = tool === next ? "" : next;
    for (const b of studio.querySelectorAll(".studio-tool[data-tool]")) b.setAttribute("aria-pressed", String(b.dataset.tool === tool));
    wrap.dataset.tool = tool === "resize" ? "" : tool;
    closePopovers($("studioResize"));
    if (tool !== "resize") $("studioResize").hidden = true;
    if (tool === "resize") { fillResize(); openPopover($("studioResize")); }
    if (tool !== "comment") $("studioCommentBox").hidden = true;
    if (tool === "comment") toast("Click the image to add a comment.");
  }
  for (const b of studio.querySelectorAll(".studio-tool[data-tool]")) b.addEventListener("click", () => { if (api() && api().ready()) setTool(b.dataset.tool); });

  function syncOverlay() { if (overlay.width !== canvas.width || overlay.height !== canvas.height) { overlay.width = canvas.width; overlay.height = canvas.height; } }
  const point = event => { const r = overlay.getBoundingClientRect(); return { x: (event.clientX - r.left) * canvas.width / Math.max(1, r.width), y: (event.clientY - r.top) * canvas.height / Math.max(1, r.height), fx: (event.clientX - r.left) / Math.max(1, r.width), fy: (event.clientY - r.top) / Math.max(1, r.height) }; };
  const copyOfCanvas = () => { const c = document.createElement("canvas"); c.width = canvas.width; c.height = canvas.height; c.getContext("2d").drawImage(canvas, 0, 0); return c; };
  const lineSize = factor => Math.max(3, Math.round(Math.min(canvas.width, canvas.height) * factor));

  // ---- Markup and Erase: draw a stroke, commit it when the pointer lifts ----
  let stroke = null;
  overlay.addEventListener("pointerdown", event => {
    if (!api() || !api().ready()) return;
    if (tool === "comment") { placePin(point(event)); return; }
    if (tool !== "markup" && tool !== "erase") return;
    syncOverlay(); event.preventDefault(); overlay.setPointerCapture(event.pointerId);
    const p = point(event);
    stroke = { tool, size: tool === "markup" ? lineSize(0.006) : lineSize(0.035), points: [p] };
    paintStroke(overlay.getContext("2d"), stroke, true);
  });
  overlay.addEventListener("pointermove", event => { if (!stroke) return; stroke.points.push(point(event)); const ctx = overlay.getContext("2d"); ctx.clearRect(0, 0, overlay.width, overlay.height); paintStroke(ctx, stroke, true); });
  async function endStroke() {
    if (!stroke) return; const done = stroke; stroke = null;
    overlay.getContext("2d").clearRect(0, 0, overlay.width, overlay.height);
    const out = copyOfCanvas(); paintStroke(out.getContext("2d"), done, false);
    if (done.tool === "erase") api().transparent = true;
    await api().commit(out);
  }
  overlay.addEventListener("pointerup", endStroke); overlay.addEventListener("pointercancel", endStroke);
  function paintStroke(ctx, s, preview) {
    ctx.save(); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.lineWidth = s.size;
    if (s.tool === "markup") ctx.strokeStyle = "#ff4d3d"; else if (preview) ctx.strokeStyle = "rgba(255,255,255,.55)"; else { ctx.globalCompositeOperation = "destination-out"; ctx.strokeStyle = "#000"; }
    ctx.beginPath(); ctx.moveTo(s.points[0].x, s.points[0].y);
    if (s.points.length === 1) ctx.lineTo(s.points[0].x + 0.01, s.points[0].y);
    for (let i = 1; i < s.points.length; i++) { const a = s.points[i - 1], b = s.points[i]; ctx.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2); }
    ctx.stroke(); ctx.restore();
  }

  // ---- Comment: numbered pins; they are drawn into the picture when it is sent so the model can see which note belongs where ----
  let pins = [], activePin = null;
  function renderPins() {
    pinsLayer.replaceChildren();
    pins.forEach((pin, i) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "studio-pin"; b.textContent = String(i + 1); b.style.left = pin.fx * 100 + "%"; b.style.top = pin.fy * 100 + "%";
      b.setAttribute("aria-label", "Comment " + (i + 1) + (pin.text ? ": " + pin.text : ""));
      b.addEventListener("click", event => { event.stopPropagation(); openComment(pin, b); });
      pinsLayer.append(b);
    });
  }
  function placePin(p) { const pin = { fx: p.fx, fy: p.fy, text: "" }; pins.push(pin); renderPins(); openComment(pin, pinsLayer.lastElementChild); }
  function openComment(pin, anchor) {
    activePin = pin; const box = $("studioCommentBox"); $("studioCommentText").value = pin.text;
    openPopover(box);
    const v = viewport.getBoundingClientRect(), a = anchor.getBoundingClientRect(), pane = box.offsetParent ? box.offsetParent.getBoundingClientRect() : v;
    box.style.left = Math.max(12, Math.min(a.left - pane.left + 22, pane.width - 280)) + "px"; box.style.top = Math.max(60, a.top - pane.top - 6) + "px";
    $("studioCommentText").focus();
  }
  $("studioCommentSave").addEventListener("click", () => { if (activePin) { activePin.text = $("studioCommentText").value.trim().slice(0, 200); if (!activePin.text) pins = pins.filter(p => p !== activePin); } activePin = null; renderPins(); closePopovers(); });
  $("studioCommentDelete").addEventListener("click", () => { pins = pins.filter(p => p !== activePin); activePin = null; renderPins(); closePopovers(); });
  $("studioCommentText").addEventListener("keydown", event => { if (event.key === "Enter" && !event.shiftKey) { event.preventDefault(); $("studioCommentSave").click(); } });

  // ---- Remove BG: clear the plain background that touches the edges ----
  function removeBackground() {
    const w = canvas.width, h = canvas.height, out = copyOfCanvas(), ctx = out.getContext("2d"), img = ctx.getImageData(0, 0, w, h), d = img.data;
    const at = (x, y) => (y * w + x) * 4;
    const corners = [at(0, 0), at(w - 1, 0), at(0, h - 1), at(w - 1, h - 1)];
    let r = 0, g = 0, b = 0; for (const i of corners) { r += d[i]; g += d[i + 1]; b += d[i + 2]; } r /= 4; g /= 4; b /= 4;
    const tol = 52, tol2 = tol * tol, dist = i => { const dr = d[i] - r, dg = d[i + 1] - g, db = d[i + 2] - b; return dr * dr + dg * dg + db * db; };
    const seen = new Uint8Array(w * h), queue = new Int32Array(w * h); let head = 0, tail = 0, cleared = 0;
    const push = (x, y) => { const k = y * w + x; if (!seen[k] && d[k * 4 + 3] > 0 && dist(k * 4) <= tol2) { seen[k] = 1; queue[tail++] = k; } };
    for (let x = 0; x < w; x++) { push(x, 0); push(x, h - 1); } for (let y = 0; y < h; y++) { push(0, y); push(w - 1, y); }
    while (head < tail) { const k = queue[head++], x = k % w, y = (k / w) | 0; d[k * 4 + 3] = 0; cleared++; if (x > 0) push(x - 1, y); if (x < w - 1) push(x + 1, y); if (y > 0) push(x, y - 1); if (y < h - 1) push(x, y + 1); }
    const share = cleared / (w * h);
    if (share < 0.02) { toast("I couldn't find a plain background to remove. This works best on a solid colour.", "error"); return null; }
    if (share > 0.97) { toast("That would remove nearly the whole picture, so I left it unchanged.", "error"); return null; }
    // soften the cut: the pixels touching the removed area become semi-transparent
    for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const k = y * w + x; if (!seen[k] && (seen[k - 1] || seen[k + 1] || seen[k - w] || seen[k + w])) d[k * 4 + 3] = Math.min(d[k * 4 + 3], 170); }
    ctx.putImageData(img, 0, 0); return out;
  }
  $("studioRemoveBg").addEventListener("click", async () => {
    if (!api() || !api().ready()) return; closePopovers();
    const out = removeBackground(); if (!out) return;
    api().transparent = true; await api().commit(out); toast("Background removed.");
  });

  // ---- Resize ----
  function fillResize() { $("resizeWidth").value = String(canvas.width); $("resizeHeight").value = String(canvas.height); }
  $("resizeWidth").addEventListener("input", () => { if ($("resizeLock").checked && canvas.width) $("resizeHeight").value = String(Math.max(1, Math.round(Number($("resizeWidth").value) * canvas.height / canvas.width))); });
  $("resizeHeight").addEventListener("input", () => { if ($("resizeLock").checked && canvas.height) $("resizeWidth").value = String(Math.max(1, Math.round(Number($("resizeHeight").value) * canvas.width / canvas.height))); });
  $("resizeCancel").addEventListener("click", () => { setTool("resize"); });
  $("resizeApply").addEventListener("click", async () => {
    const w = Math.round(Number($("resizeWidth").value)), h = Math.round(Number($("resizeHeight").value));
    if (!(w >= 16 && h >= 16 && w <= 4096 && h <= 4096)) { toast("Choose a width and height between 16 and 4096 pixels.", "error"); return; }
    const out = document.createElement("canvas"); out.width = w; out.height = h; const ctx = out.getContext("2d"); ctx.imageSmoothingQuality = "high"; ctx.drawImage(canvas, 0, 0, w, h);
    setTool("resize"); await api().commit(out);
  });

  // ---- top bar: download and share ----
  $("studioDownload").addEventListener("click", () => $("saveEditedFile").click());
  $("studioShare").addEventListener("click", () => {
    if (!api() || !api().ready()) return;
    canvas.toBlob(async blob => {
      if (!blob) return;
      const file = new File([blob], (api().fileName().replace(/\.[^.]+$/, "") || "image") + ".png", { type: "image/png" });
      try {
        if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return; }
        if (navigator.clipboard && window.ClipboardItem) { await navigator.clipboard.write([new ClipboardItem({ "image/png": blob })]); toast("Image copied to the clipboard."); return; }
      } catch (error) { if (error && error.name === "AbortError") return; }
      toast("Sharing isn't available here. Use Download instead.", "error");
    }, "image/png");
  });

  // ---- Describe edits: bake the pins into the picture, then hand picture and text to the chat ----
  function bakePins() {
    const out = copyOfCanvas(), ctx = out.getContext("2d"), r = lineSize(0.016);
    pins.forEach((pin, i) => { const x = pin.fx * out.width, y = pin.fy * out.height; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fillStyle = "#ff4d3d"; ctx.fill(); ctx.lineWidth = Math.max(2, r / 6); ctx.strokeStyle = "#fff"; ctx.stroke(); ctx.fillStyle = "#fff"; ctx.font = "700 " + Math.round(r * 1.2) + "px sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(String(i + 1), x, y + 1); });
    return out;
  }
  $("studioComposer").addEventListener("submit", async event => {
    event.preventDefault();
    if (!api() || !api().ready()) return;
    const typed = $("studioPrompt").value.trim();
    const notes = pins.filter(p => p.text).map((p, i) => "Pin " + (i + 1) + ": " + p.text);
    if (!typed && !notes.length) { toast("Describe the edit you want first.", "error"); $("studioPrompt").focus(); return; }
    const text = [typed, notes.length ? "Comments on the numbered pins in the image:\n" + notes.join("\n") : ""].filter(Boolean).join("\n\n");
    if (pins.length) await api().commit(bakePins());
    api().pendingPrompt = { text };
    $("studioPrompt").value = ""; pins = []; renderPins();
    $("attachEditedImage").click();
  });

  // a new image: clear tools, pins and zoom
  new MutationObserver(() => { if (!$("imageEditorPane").hidden) { pins = []; renderPins(); zoom = "fit"; applyZoom(); setTool(""); closePopovers(); syncOverlay(); } }).observe($("imageEditorPane"), { attributes: true, attributeFilter: ["hidden"] });
  new MutationObserver(() => { if (studio.hidden) { closePopovers(); setTool(""); } }).observe(studio, { attributes: true, attributeFilter: ["hidden"] });
  void reduced;
})();
