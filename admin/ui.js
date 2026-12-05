export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === undefined || value === null || value === false) continue;
    if (key === "class" || key === "className") node.className = value;
    else if (key === "style" && typeof value === "object") Object.assign(node.style, value);
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (key === "html") node.innerHTML = value;
    else if (key.startsWith("on") && typeof value === "function") node.addEventListener(key.slice(2).toLowerCase(), value);
    else if (key === "value" || key === "checked" || key === "selected") node[key] = value;
    else node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of children.flat(4)) {
    if (child === undefined || child === null || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
  return node;
}

export function formatDate(value, withTime = true) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  const pad = number => String(number).padStart(2, "0");
  const base = `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  return withTime ? `${base} ${pad(date.getHours())}:${pad(date.getMinutes())}` : base;
}

export function formatBytes(bytes) {
  const size = Number(bytes) || 0;
  if (size < 1024) return size + " B";
  if (size < 1024 * 1024) return (size / 1024).toFixed(1) + " KB";
  if (size < 1024 * 1024 * 1024) return (size / 1024 / 1024).toFixed(1) + " MB";
  return (size / 1024 / 1024 / 1024).toFixed(2) + " GB";
}

const STATUS_LABELS = { draft: "草稿", published: "已发布", archived: "已下架" };

export function statusChip(status) {
  return el("span", { class: "cms-chip cms-chip-" + status }, STATUS_LABELS[status] || status);
}

export function kindLabel(kind) {
  return { project: "游戏作品", design: "游戏策划", development: "游戏开发" }[kind] || kind;
}

export function toast(message, type = "info", timeout = 3600) {
  let container = document.querySelector(".cms-toasts");
  if (!container) {
    container = el("div", { class: "cms-toasts" });
    document.body.append(container);
  }
  const item = el("div", { class: "cms-toast cms-toast-" + type, role: "status" }, message);
  container.append(item);
  setTimeout(() => {
    item.classList.add("is-leaving");
    setTimeout(() => item.remove(), 240);
  }, timeout);
}

export function openModal({ title, body, size = "md", actions = [] }) {
  const overlay = el("div", { class: "cms-modal-overlay", role: "dialog", "aria-modal": "true" });
  const root = el("div", { class: "cms-modal cms-modal-" + size });
  const close = () => {
    overlay.classList.add("is-closing");
    setTimeout(() => overlay.remove(), 160);
    document.removeEventListener("keydown", onKey);
    root.dispatchEvent(new CustomEvent("cms:closed"));
  };
  const onKey = event => {
    if (event.key === "Escape") close();
  };
  document.addEventListener("keydown", onKey);
  const head = el("div", { class: "cms-modal-head" },
    el("h3", {}, title),
    el("button", { class: "cms-icon-btn", type: "button", "aria-label": "关闭", onClick: close }, "✕"));
  const content = el("div", { class: "cms-modal-body" });
  content.append(typeof body === "function" ? body(close) : body);
  const footer = el("div", { class: "cms-modal-foot" });
  for (const action of actions) {
    footer.append(el("button", {
      class: "cms-btn " + (action.variant ? "cms-btn-" + action.variant : "cms-btn-ghost"),
      type: "button",
      onClick: () => action.onClick(close),
    }, action.label));
  }
  root.append(head, content, footer);
  overlay.append(root);
  overlay.addEventListener("mousedown", event => {
    if (event.target === overlay) close();
  });
  document.body.append(overlay);
  return { root, content, close };
}

export function confirmAction(message, { danger = false, confirmLabel = "确认" } = {}) {
  return new Promise(resolve => {
    const modal = openModal({
      title: danger ? "危险操作" : "请确认",
      size: "sm",
      body: el("p", { class: "cms-muted" }, message),
      actions: [
        { label: "取消", onClick: close => { close(); resolve(false); } },
        { label: confirmLabel, variant: danger ? "danger" : "primary", onClick: close => { close(); resolve(true); } },
      ],
    });
    modal.root.addEventListener("cms:closed", () => resolve(false), { once: true });
  });
}

export function spinner(label = "加载中…") {
  return el("div", { class: "cms-loading" }, el("span", { class: "cms-spinner" }), label);
}

export function emptyState(title, description, action) {
  return el("div", { class: "cms-empty" },
    el("div", { class: "cms-empty-mark" }, "◇"),
    el("h3", {}, title),
    description ? el("p", { class: "cms-muted" }, description) : null,
    action || null);
}

export function debounce(fn, delay = 600) {
  let timer = 0;
  const wrapped = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
  wrapped.flush = (...args) => {
    clearTimeout(timer);
    return fn(...args);
  };
  return wrapped;
}
