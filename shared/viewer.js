/* Fullscreen artwork viewer shared by the portfolio and standalone showcases. */
(() => {
  const viewer = document.createElement("dialog");
  viewer.id = "flora-viewer";
  viewer.setAttribute("aria-label", "图片预览");
  viewer.innerHTML = `
    <button type="button" data-close autofocus aria-label="关闭预览">关闭　×</button>
    <img draggable="false" alt="">
    <button type="button" data-prev aria-label="上一张">‹ <span>上一张</span></button>
    <button type="button" data-next aria-label="下一张"><span>下一张</span> ›</button>
    <div aria-live="polite"><strong></strong><span></span></div>`;
  document.body.append(viewer);
  const get = selector => viewer.querySelector(selector);
  const photo = get("img");
  let items = [], index = 0, onChange, start;
  function show(next) {
    index = (next + items.length) % items.length;
    const {src, caption} = items[index];
    photo.alt = caption || "作品图片";
    photo.src = src;
    get("strong").textContent = (index + 1) + " / " + items.length;
    get("div span").textContent = caption || "";
    get("[data-prev]").hidden = get("[data-next]").hidden = items.length < 2;
    onChange?.(index);
  }
  photo.onerror = () => { get("div span").textContent = "图片加载失败，请切换图片或稍后重试"; };
  window.openFloraViewer = (list, current, sync) => {
    if (!list.length || current < 0) return;
    items = list;
    onChange = sync;
    show(current);
    viewer.showModal();
  };
  get("[data-close]").onclick = () => viewer.close();
  get("[data-prev]").onclick = () => show(index - 1);
  get("[data-next]").onclick = () => show(index + 1);
  viewer.onclick = e => { if (e.target === viewer) viewer.close(); };
  viewer.onkeydown = e => {
    e.stopPropagation();
    if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
      e.preventDefault();
      show(index + (e.key === "ArrowLeft" ? -1 : 1));
    }
  };
  viewer.addEventListener("touchstart", e => {
    start = e.touches.length === 1 ? e.touches[0] : null;
  }, {passive:true});
  viewer.addEventListener("touchend", e => {
    if (!start || e.touches.length) return;
    const end = e.changedTouches[0], dx = end.clientX - start.clientX;
    if (Math.abs(dx) > 48 && Math.abs(dx) > 1.5 * Math.abs(end.clientY - start.clientY)) {
      show(index + (dx < 0 ? 1 : -1));
    }
    start = null;
  }, {passive:true});
  viewer.onclose = () => {
    items = [];
    onChange = start = null;
    photo.removeAttribute("src");
  };
  window.addEventListener("hashchange", () => viewer.close());

  // Linked cards still navigate. Only content images and direct image links open here.
  const detail = () => /^#\/(project|design|development)\/[^/?]+/.test(location.hash);
  function eligible(img) {
    if (!img?.src || !img.closest("main, .dev-detail") || img.closest("dialog,nav,header,.dev-card,.flora-cover,[aria-hidden=true]")) return false;
    const link = img.closest("a");
    return !link || link.target === "_blank" && (link.closest("figure") || /\.(png|webp|jpe?g|gif|avif|svg)$/i.test(link.pathname));
  }
  function source(img) {
    return new URL(img.closest("a")?.href || img.dataset.original || img.srcset?.split(", ").pop().split(" ")[0] || img.src, location.href).href;
  }
  document.addEventListener("click", e => {
    const cover = e.target.closest(".flora-magnify");
    if (cover) {
      const buttons = [...document.querySelectorAll(".flora-magnify")].filter(b => b.getClientRects().length);
      window.openFloraViewer(buttons.map(b => ({
        src:b.dataset.cover, caption:b.getAttribute("aria-label").replace("放大封面：","")
      })), buttons.indexOf(cover));
      return;
    }
    if (!detail() || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey || viewer.open) return;
    const img = e.target.closest("img") || e.target.closest("button,a")?.querySelector("img");
    if (!eligible(img)) return;
    const unique = new Map();
    for (const node of document.images) {
      if (!eligible(node) || !node.getClientRects().length) continue;
      const src = source(node);
      if (!unique.has(src)) unique.set(src, {src, caption:node.closest("figure")?.querySelector("figcaption")?.textContent || node.alt});
    }
    const current = [...unique.keys()].indexOf(source(img));
    if (current < 0) return;
    e.preventDefault();
    e.stopPropagation();
    window.openFloraViewer([...unique.values()], current);
  }, true);
})();
