const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const projectId = params.get("id") || "";
const state = {
  item: null,
  game: null,
  frame: null,
  poll: null,
  timeout: null,
  ready: false,
  started: false,
  progress: 0,
  frameLoadedAt: 0,
  exitUrl: "/#/development",
  mobileConfirmed: false,
};

const STATUS_LABELS = { completed: "已完成", "in-progress": "开发中", experiment: "技术实验" };
const CATEGORY_LABELS = {
  gameplay: "玩法与系统",
  "ai-assisted": "AI 辅助开发",
  "game-ai": "游戏 AI",
  "art-workflow": "AI美术与资产工作流",
  prototype: "可玩技术原型",
  engineering: "测试与优化",
  "technical-art": "TA 技术美术",
};

const elements = {
  title: $("title"),
  summary: $("summary"),
  eyebrow: $("eyebrow"),
  meta: $("meta"),
  crumbTitle: $("crumbTitle"),
  exitLink: $("exitLink"),
  poster: $("poster"),
  posterBg: $("posterBg"),
  posterTitle: $("posterTitle"),
  posterHint: $("posterHint"),
  startBtn: $("startBtn"),
  stage: $("stage"),
  shell: $("shell"),
  frameHost: $("frameHost"),
  loader: $("loader"),
  progressBar: $("progressBar"),
  progressBarWrap: $("progressBarWrap"),
  progressText: $("progressText"),
  error: $("error"),
  errorText: $("errorText"),
  retryBtn: $("retryBtn"),
  toolbar: $("toolbar"),
  fsBtn: $("fsBtn"),
  restartBtn: $("restartBtn"),
  exitBtn: $("exitBtn"),
  volume: $("volume"),
  volumeValue: $("volumeValue"),
  deviceNote: $("deviceNote"),
  objectivePanel: $("objectivePanel"),
  objective: $("objective"),
  controlsPanel: $("controlsPanel"),
  controls: $("controls"),
  techPanel: $("techPanel"),
  tech: $("tech"),
  docsSection: $("docsSection"),
  documents: $("documents"),
  shotsSection: $("shotsSection"),
  screenshots: $("screenshots"),
  notice: $("notice"),
  noticeText: $("noticeText"),
  noticeBack: $("noticeBack"),
  mobileDialog: $("mobileDialog"),
  mobileContinue: $("mobileContinue"),
  mobileCancel: $("mobileCancel"),
};

function webglSupported() {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2") || canvas.getContext("webgl"));
  } catch {
    return false;
  }
}

function isMobile() {
  return window.matchMedia("(max-width: 820px), (pointer: coarse)").matches;
}

function safeMediaUrl(value) {
  if (!value || typeof value !== "string") return "";
  try {
    const url = new URL(value, location.origin);
    if (url.protocol === "https:" || url.origin === location.origin) return url.href;
  } catch {}
  return "";
}

function playable(game) {
  return Boolean(game && game.enabled && (game.playUrl || game.buildId));
}

function resolvePlayUrl(game) {
  const direct = safeMediaUrl(game.playUrl);
  if (direct) return direct;
  if (game.buildId) {
    const entry = String(game.entry || "index.html").replace(/^\/+/, "");
    return "/games/" + encodeURIComponent(game.buildId) + "/" + entry;
  }
  return "";
}

function splitTags(value) {
  if (!value) return [];
  return String(value).split(/\s*[·|,，、/]\s*/).map(item => item.trim()).filter(Boolean).slice(0, 8);
}

function chip(text, accent = false) {
  const span = document.createElement("span");
  span.className = "play-chip" + (accent ? " play-chip-accent" : "");
  span.textContent = text;
  return span;
}

function renderMeta(item, game) {
  elements.meta.replaceChildren();
  if (game) {
    elements.meta.append(chip(game.engine || "Unity WebGL", true));
    if (game.unityVersion) elements.meta.append(chip(game.unityVersion));
    if (item.status && STATUS_LABELS[item.status]) elements.meta.append(chip(STATUS_LABELS[item.status]));
    for (const tag of splitTags(game.tags)) elements.meta.append(chip(tag));
    if (game.fileCount) elements.meta.append(chip(`${game.fileCount} 个构建文件`));
  } else {
    elements.meta.append(chip(CATEGORY_LABELS[item.category] || "游戏开发"));
    if (item.status && STATUS_LABELS[item.status]) elements.meta.append(chip(STATUS_LABELS[item.status]));
  }
}

function renderControls(text) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean);
  if (lines.length === 1 && /[｜|]/.test(lines[0])) {
    lines.splice(0, 1, ...lines[0].split(/[｜|]/).map(item => item.trim()).filter(Boolean));
  }
  elements.controls.replaceChildren();
  for (const line of lines) {
    const row = document.createElement("div");
    row.className = "play-control";
    const match = /^([^：:\s]{1,16})\s*[：:]?\s*(.*)$/.exec(line);
    const key = match && match[2] ? match[1] : "";
    const label = match && match[2] ? match[2] : line;
    if (key) {
      const kbd = document.createElement("kbd");
      kbd.textContent = key;
      row.append(kbd);
    }
    const span = document.createElement("span");
    span.textContent = label;
    row.append(span);
    elements.controls.append(row);
  }
}

function renderDocuments(game) {
  const documents = Array.isArray(game?.documents) ? game.documents : [];
  elements.documents.replaceChildren();
  if (!documents.length) {
    elements.docsSection.hidden = true;
    return;
  }
  elements.docsSection.hidden = false;
  for (const document of documents) {
    const url = safeMediaUrl(document.url);
    if (!url) continue;
    const row = document.createElement("div");
    row.className = "play-doc";
    const name = document.createElement("span");
    name.className = "play-doc-name";
    name.textContent = "📄 " + (document.name || "技术文档") + (document.size ? " · " + document.size : "");
    const actions = document.createElement("div");
    actions.className = "play-doc-actions";
    const preview = document.createElement("a");
    preview.href = url;
    preview.target = "_blank";
    preview.rel = "noopener noreferrer";
    preview.textContent = "预览";
    const download = document.createElement("a");
    download.href = url;
    download.download = "";
    download.textContent = "下载";
    actions.append(preview, download);
    row.append(name, actions);
    elements.documents.append(row);
  }
  if (!elements.documents.children.length) elements.docsSection.hidden = true;
}

function renderScreenshots(item) {
  const screenshots = Array.isArray(item.screenshots) ? item.screenshots : [];
  elements.screenshots.replaceChildren();
  if (!screenshots.length) {
    elements.shotsSection.hidden = true;
    return;
  }
  elements.shotsSection.hidden = false;
  screenshots.forEach((image, index) => {
    const url = safeMediaUrl(image.url);
    if (!url) return;
    const figure = document.createElement("figure");
    const link = document.createElement("a");
    link.href = url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    const img = document.createElement("img");
    img.src = url;
    img.alt = image.caption || item.title + " 开发截图 " + (index + 1);
    img.loading = "lazy";
    img.decoding = "async";
    link.append(img);
    const caption = document.createElement("figcaption");
    caption.textContent = image.caption || "开发截图 " + (index + 1);
    figure.append(link, caption);
    elements.screenshots.append(figure);
  });
  if (!elements.screenshots.children.length) elements.shotsSection.hidden = true;
}

function setProgress(value) {
  const next = Math.max(0, Math.min(100, Math.round(Number(value) || 0)));
  state.progress = Math.max(state.progress, next);
  elements.progressBar.style.width = state.progress + "%";
  elements.progressText.textContent = state.progress + "%";
  elements.progressBarWrap.setAttribute("aria-valuenow", String(state.progress));
}

function clearTimers() {
  if (state.poll) clearInterval(state.poll);
  if (state.timeout) clearTimeout(state.timeout);
  state.poll = null;
  state.timeout = null;
}

function destroyFrame() {
  clearTimers();
  if (state.frame) {
    try { state.frame.src = "about:blank"; } catch {}
    state.frame.remove();
    state.frame = null;
  }
  elements.frameHost.replaceChildren();
  elements.frameHost.hidden = true;
  state.ready = false;
  state.started = false;
  state.progress = 0;
  setProgress(0);
}

function resetStage({ showPoster = false } = {}) {
  destroyFrame();
  elements.loader.hidden = true;
  elements.error.hidden = true;
  elements.toolbar.hidden = true;
  elements.poster.hidden = !showPoster;
}

function showError(message) {
  destroyFrame();
  elements.loader.hidden = true;
  elements.poster.hidden = true;
  elements.toolbar.hidden = true;
  elements.error.hidden = false;
  elements.errorText.textContent = message;
}

function unityInstance() {
  try {
    const win = state.frame?.contentWindow;
    if (!win) return null;
    return win.unityInstance || win.__unityInstance || win.gameInstance || null;
  } catch {
    return null;
  }
}

function markReady() {
  if (!state.frame || state.ready) return;
  state.ready = true;
  clearTimers();
  setProgress(100);
  setTimeout(() => {
    if (state.ready) elements.loader.hidden = true;
  }, 320);
  applyVolume();
}

function pollFrame() {
  if (!state.frame) return;
  let document_;
  try {
    document_ = state.frame.contentDocument;
  } catch {
    return;
  }
  if (!document_) return;

  if (state.frameLoadedAt && Date.now() - state.frameLoadedAt > 1500 && !document_.querySelector("canvas") &&
      /not found|404|cannot get/i.test(document_.body?.textContent || "")) {
    showError("找不到游戏构建文件。请在后台重新上传 Unity WebGL ZIP 压缩包。");
    return;
  }

  const warning = document_.querySelector("#unity-warning");
  if (warning && /error|failed|exception|not supported/i.test(warning.textContent || "")) {
    showError("Unity WebGL 初始化失败：" + (warning.textContent || "").trim().slice(0, 180));
    return;
  }

  const instance = unityInstance();
  const loadingBar = document_.querySelector("#unity-loading-bar");
  const progressBar = document_.querySelector("#unity-progress-bar-full");
  if (progressBar) {
    const width = parseFloat(progressBar.style.width);
    if (Number.isFinite(width)) setProgress(Math.min(96, width));
  }
  const canvas = document_.querySelector("canvas");
  if (instance || (loadingBar && getComputedStyle(loadingBar).display === "none")) {
    markReady();
    return;
  }
  if (!loadingBar && canvas && state.frameLoadedAt && Date.now() - state.frameLoadedAt > 8000) {
    markReady();
  }
}

function applyVolume() {
  const value = Number(elements.volume.value) || 0;
  elements.volumeValue.textContent = value + "%";
  if (!state.frame || !state.game?.volumeInterface) return;
  const ratio = value / 100;
  try {
    state.frame.contentWindow?.postMessage({ type: "flora:volume", value: ratio }, "*");
    const instance = unityInstance();
    if (instance && typeof instance.SendMessage === "function") {
      instance.SendMessage("FloraBridge", "SetVolume", ratio);
    }
  } catch {}
}

function startGame() {
  const game = state.game;
  const url = resolvePlayUrl(game);
  if (!state.item || !playable(game) || !url) return;
  if (!webglSupported()) {
    showError("当前浏览器未启用 WebGL。请使用最新版 Chrome、Edge 或 Firefox，并在设置中开启硬件加速。");
    return;
  }
  if (isMobile() && !state.mobileConfirmed) {
    elements.mobileDialog.hidden = false;
    return;
  }

  destroyFrame();
  elements.poster.hidden = true;
  elements.error.hidden = true;
  elements.loader.hidden = false;
  elements.toolbar.hidden = false;
  elements.frameHost.hidden = false;
  state.frameLoadedAt = 0;
  setProgress(3);
  state.started = true;

  const frame = document.createElement("iframe");
  frame.title = (state.item.title || "Unity WebGL") + " 在线试玩";
  frame.setAttribute("allowfullscreen", "");
  frame.setAttribute("allow", "fullscreen; autoplay; gamepad; xr-spatial-tracking");
  frame.addEventListener("load", () => {
    state.frameLoadedAt = Date.now();
    setProgress(Math.max(12, state.progress));
  });
  frame.addEventListener("error", () => showError("无法加载游戏页面，请检查构建文件是否完整。"));
  elements.frameHost.replaceChildren(frame);
  state.frame = frame;
  frame.src = url + (url.includes("?") ? "&" : "?") + "flora_play=" + Date.now();

  state.poll = setInterval(pollFrame, 320);
  state.timeout = setTimeout(() => {
    if (!state.ready) showError("加载超时。请检查构建文件、服务器 MIME 类型与网络连接后重试。");
  }, 180000);
}

function restartGame() {
  const shouldStart = state.started || !elements.error.hidden;
  resetStage({ showPoster: false });
  if (shouldStart || state.game) {
    setTimeout(startGame, 120);
  }
  window.scrollTo({ top: elements.shell.getBoundingClientRect().top + window.scrollY - 76, behavior: "smooth" });
}

function exitGame() {
  resetStage({ showPoster: false });
  location.href = state.exitUrl;
}

async function toggleFullscreen() {
  try {
    if (document.fullscreenElement) {
      await document.exitFullscreen();
    } else {
      await elements.shell.requestFullscreen();
    }
  } catch {
    elements.deviceNote.textContent = "当前浏览器未允许全屏，请使用 F11 或浏览器菜单进入全屏。";
  }
}

function updateFullscreenButton() {
  elements.fsBtn.textContent = document.fullscreenElement ? "⤢ 退出全屏" : "⛶ 全屏";
}

function showNotice(message) {
  elements.notice.hidden = false;
  elements.noticeText.textContent = message;
  elements.poster.hidden = true;
  elements.loader.hidden = true;
  elements.error.hidden = true;
  elements.toolbar.hidden = true;
}

function renderItem(item) {
  const game = item.game && typeof item.game === "object" ? item.game : null;
  state.item = item;
  state.game = game;
  state.exitUrl = "/#/development/" + encodeURIComponent(String(item.id));

  document.title = (item.title || "在线试玩") + " · FLORA";
  elements.title.textContent = item.title || "未命名原型";
  elements.summary.textContent = item.summary || "";
  elements.crumbTitle.textContent = item.title || "在线试玩";
  elements.posterTitle.textContent = item.title || "可玩技术原型";
  elements.exitLink.href = state.exitUrl;
  elements.noticeBack.href = state.exitUrl;
  elements.eyebrow.textContent = (CATEGORY_LABELS[item.category] || "游戏开发") + " · UNITY WEBGL PROTOTYPE";
  elements.volume.value = localStorage.getItem("flora-webgl-volume") || "80";
  renderMeta(item, game);

  const cover = safeMediaUrl(item.cover);
  if (cover) {
    elements.posterBg.style.backgroundImage = `url("${cover.replace(/"/g, "%22")}")`;
  }

  if (game?.objective) {
    elements.objectivePanel.hidden = false;
    elements.objective.textContent = game.objective;
  }
  if (game?.controls) {
    elements.controlsPanel.hidden = false;
    renderControls(game.controls);
  }
  if (game?.tech) {
    elements.techPanel.hidden = false;
    elements.tech.textContent = game.tech;
  }
  renderDocuments(game);
  renderScreenshots(item);

  const volumeBox = elements.volume.closest(".play-volume");
  const volumeLabel = volumeBox?.querySelector("span");
  if (game && game.volumeInterface) {
    elements.volume.disabled = false;
    volumeBox?.classList.remove("is-disabled");
    if (volumeLabel) volumeLabel.textContent = "音量";
  } else {
    elements.volume.disabled = true;
    volumeBox?.classList.add("is-disabled");
    elements.volume.title = "该原型未实现游戏侧音量接口";
    if (volumeLabel) volumeLabel.textContent = "音量（需游戏接口）";
  }

  if (!playable(game)) {
    elements.startBtn.disabled = true;
    elements.startBtn.textContent = "构建待上传";
    elements.posterHint.textContent = game?.buildId
      ? "构建已上传，但尚未启用在线试玩。"
      : "该原型暂未上传 Unity WebGL 构建，试玩入口已关闭。";
    showNotice("该原型暂未提供可运行构建。你仍然可以在项目详情页查看技术解析与开发记录。");
    return;
  }

  elements.startBtn.disabled = false;
  elements.startBtn.textContent = "▶ 开始试玩";
  elements.posterHint.textContent = game?.unityVersion
    ? `${game.unityVersion} · 点击开始后才加载游戏资源`
    : "点击开始后才加载游戏资源";
}

async function fetchItem(id) {
  if (!/^[a-f0-9-]{36}$/i.test(id)) return null;
  try {
    const response = await fetch("/api/public/development/" + encodeURIComponent(id), {
      credentials: "omit",
      headers: { Accept: "application/json" },
    });
    if (response.ok) return await response.json();
  } catch {}
  try {
    const response = await fetch("/data/development.json?v=" + Date.now(), { credentials: "omit" });
    if (!response.ok) throw new Error("数据不可用。");
    const list = await response.json();
    const items = Array.isArray(list) ? list : list.projects || [];
    return items.find(item => String(item.id) === id) || null;
  } catch {
    return null;
  }
}

elements.startBtn.addEventListener("click", () => startGame());
elements.retryBtn.addEventListener("click", () => startGame());
elements.restartBtn.addEventListener("click", () => restartGame());
elements.exitBtn.addEventListener("click", () => exitGame());
elements.fsBtn.addEventListener("click", () => toggleFullscreen());
elements.volume.addEventListener("input", () => {
  localStorage.setItem("flora-webgl-volume", elements.volume.value);
  applyVolume();
});
document.addEventListener("fullscreenchange", updateFullscreenButton);
elements.mobileContinue.addEventListener("click", () => {
  state.mobileConfirmed = true;
  elements.mobileDialog.hidden = true;
  startGame();
});
elements.mobileCancel.addEventListener("click", () => {
  elements.mobileDialog.hidden = true;
});
window.addEventListener("pagehide", () => destroyFrame());

(async function boot() {
  if (!projectId) {
    showNotice("缺少项目 ID。请从游戏开发栏目进入试玩页。");
    return;
  }
  const item = await fetchItem(projectId);
  if (!item) {
    elements.title.textContent = "未找到该项目";
    elements.summary.textContent = "该项目可能尚未发布或已下架。";
    showNotice("项目不存在或尚未发布，无法开始试玩。");
    return;
  }
  renderItem(item);
})();
