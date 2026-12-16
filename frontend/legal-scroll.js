(() => {
  "use strict";
  const rail = document.querySelector(".legal-scroll-rail");
  if (!rail) return;
  const track = rail.querySelector(".legal-scroll-rail__track");
  const progress = rail.querySelector(".legal-scroll-rail__progress");
  const thumb = rail.querySelector(".legal-scroll-rail__marker");
  if (!track || !progress || !thumb) return;
  let dragging = false;
  let dragOffset = 0;
  let frame = 0;
  const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
  const maxTravel = () => Math.max(0, rail.clientHeight - thumb.offsetHeight);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  function render() {
    frame = 0;
    const range = maxScroll();
    const ratio = range ? clamp(window.scrollY / range, 0, 1) : 0;
    thumb.style.top = (maxTravel() * ratio) + "px";
    progress.style.transform = "scaleY(" + ratio + ")";
    thumb.setAttribute("aria-valuenow", String(Math.round(ratio * 100)));
    rail.hidden = range <= 0;
  }
  function scheduleRender() {
    if (!frame) frame = window.requestAnimationFrame(render);
  }
  function scrollToRatio(ratio) {
    window.scrollTo({ top: clamp(ratio, 0, 1) * maxScroll(), behavior: "auto" });
    render();
  }
  function ratioFromPointer(clientY) {
    const rect = rail.getBoundingClientRect();
    const travel = maxTravel();
    return travel ? clamp((clientY - rect.top - dragOffset) / travel, 0, 1) : 0;
  }
  thumb.addEventListener("pointerdown", event => {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    dragging = true;
    dragOffset = event.clientY - thumb.getBoundingClientRect().top;
    thumb.setPointerCapture(event.pointerId);
    event.preventDefault();
  });
  thumb.addEventListener("pointermove", event => {
    if (dragging) scrollToRatio(ratioFromPointer(event.clientY));
  });
  function stopDragging() { dragging = false; }
  thumb.addEventListener("pointerup", stopDragging);
  thumb.addEventListener("pointercancel", stopDragging);
  thumb.addEventListener("lostpointercapture", stopDragging);
  track.addEventListener("pointerdown", event => {
    if (event.target === thumb || thumb.contains(event.target)) return;
    dragOffset = thumb.offsetHeight / 2;
    scrollToRatio(ratioFromPointer(event.clientY));
  });
  thumb.addEventListener("keydown", event => {
    const page = window.innerHeight * 0.85;
    let target = null;
    if (event.key === "ArrowDown") target = window.scrollY + 48;
    else if (event.key === "ArrowUp") target = window.scrollY - 48;
    else if (event.key === "PageDown") target = window.scrollY + page;
    else if (event.key === "PageUp") target = window.scrollY - page;
    else if (event.key === "Home") target = 0;
    else if (event.key === "End") target = maxScroll();
    if (target === null) return;
    event.preventDefault();
    window.scrollTo({ top: clamp(target, 0, maxScroll()), behavior: "auto" });
  });
  window.addEventListener("scroll", scheduleRender, { passive: true });
  window.addEventListener("resize", scheduleRender, { passive: true });
  if (window.ResizeObserver) new ResizeObserver(scheduleRender).observe(document.body);
  render();
})();