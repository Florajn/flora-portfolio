const channels = [
  { title: "在线简历", label: "RESUME", href: "#/resume", theme: "resume", description: "傅秀叶的项目经历与专业能力", image: "/resume-interactive/envelope-front.webp?v=clean" },
  { title: "游戏作品", label: "GAMES", href: "#/projects", theme: "games", description: "游戏项目与开发实录", image: "/images/home-cabinet.webp" },
  { title: "游戏策划", label: "DESIGN LAB", href: "#/teardown", theme: "lab", description: "玩法设计、系统研究与作品拆解", image: "/images/design-lab/category-art.webp" },
  { title: "游戏开发", label: "GAME DEVELOPMENT", href: "#/development", theme: "development", description: "功能实现、技术原型与开发复盘" },
];

const directions = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

const tones = {
  select: [392], confirm: [440, 660, 880], click: [262],
};

let muted = false;
let lastChannel = 0;
let returnToSelection = false;

export function mountArcade(root) {
  root.innerHTML = `
    <section class="cabinet-journey" aria-label="FLORA 街机作品集">
      <div class="cabinet-sticky">
        <div class="cabinet-layout">
          <div class="cabinet-copy">
            <p class="cabinet-brand"><strong>FLORA</strong><span>傅秀叶</span></p>
            <h1>游戏策划<span>与开发</span></h1>
            <p>玩法原型、系统设计与关卡制作</p>
            <a class="cabinet-start" href="#/home?arcade=1">进入街机展台</a>
            <nav class="cabinet-main-menu" aria-label="作品集主菜单">
              ${channels.map((channel, index) => `<a href="${channel.href}"><i class="menu-icon arcade-${channel.theme}" aria-hidden="true"></i><span>LEVEL 0${index + 1} / ${channel.label}</span><b>${channel.title}</b></a>`).join("")}
            </nav>
          </div>
          <div class="cabinet-bay">
            <div class="cabinet-exhibit-bar">
              <a href="#/home">返回主菜单</a>
              <h1>街机展台</h1>
            </div>
            <div class="cabinet-model">
              <img class="cabinet-preview" src="/images/cabinet-preview.webp" width="572" height="690" alt="" fetchpriority="high">
              <canvas tabindex="0" aria-label="3D 街机。拖动机身旋转，方向键选频道，Enter 确认，Escape 返回"></canvas>
              <p class="cabinet-render-status" role="status">正在加载 3D 街机…</p>
              <div class="cabinet-model-controls"><span>拖动机身平转</span><button type="button" class="cabinet-reset">重置视角</button></div>
            </div>
            <div class="cabinet-key-guide" aria-label="街机操作提示"></div>
            <div class="cabinet-inputs" aria-label="街机操作">
              <button type="button" data-action="previous" aria-label="上一个频道">←</button>
              <button type="button" data-action="next" aria-label="下一个频道">→</button>
              <button type="button" data-action="confirm">确认</button>
              <button type="button" data-action="back">返回</button>
              <button type="button" data-action="info" aria-expanded="false">介绍</button>
              <button type="button" data-action="mute" aria-pressed="false">静音</button>
            </div>
          </div>
        </div>
      </div>
    </section>
    <section class="cabinet-gallery" aria-labelledby="cabinet-gallery-title">
      <div class="cabinet-gallery-inner">
        <h2 id="cabinet-gallery-title">选择游戏频道</h2>
        <div class="channel-deck" aria-label="作品集频道">
          ${channels.map((channel, index) => `
            <a class="channel-card arcade-${channel.theme}" data-channel="${index}" href="${channel.href}">
              <div class="channel-art"><span><small>LEVEL 0${index + 1}</small>${channel.label}</span></div>
              <div class="channel-copy"><h3>${channel.title}</h3><p>${channel.description}</p><span>进入${channel.title}</span></div>
            </a>`).join("")}
        </div>
      </div>
    </section>
    <dialog class="cabinet-developer" aria-labelledby="cabinet-developer-title">
      <h2 id="cabinet-developer-title">FLORA / 傅秀叶</h2>
      <p>Game Developer &amp; Designer</p>
      <form method="dialog"><button>关闭</button></form>
    </dialog>`;

  const cards = [...root.querySelectorAll(".channel-card")];
  const modelHost = root.querySelector(".cabinet-model");
  const preview = modelHost.querySelector(".cabinet-preview");
  const canvas = modelHost.querySelector("canvas");
  const renderStatus = modelHost.querySelector(".cabinet-render-status");
  const dialog = root.querySelector(".cabinet-developer");
  const infoButton = root.querySelector('[data-action="info"]');
  const muteButton = root.querySelector('[data-action="mute"]');
  const status = document.createElement("p");
  status.className = "cabinet-selection";
  status.setAttribute("role", "status");
  root.querySelector(".cabinet-bay").append(status);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const isExhibit = () => window.location.hash === "#/home?arcade=1";
  let active = returnToSelection ? lastChannel : 0;
  returnToSelection = false;
  let info = false;
  let viewer;
  let viewerLoad;
  let previewTimer;
  let previewDrag;
  let queuedTurn = 0;
  let previewTurn = 0;
  const pointers = new AbortController();
  let audio;
  let confirmTimer;
  let selecting = false;
  const guide = root.querySelector(".cabinet-key-guide");
  let disposed = false;

  function sound(name) {
    if (muted || !window.AudioContext) return;
    try {
      audio ??= new AudioContext();
      void audio.resume().catch(() => {});
      tones[name].forEach((frequency, index) => {
        const time = audio.currentTime + index * .075;
        const note = audio.createOscillator();
        const volume = audio.createGain();
        note.type = "triangle";
        note.frequency.value = frequency;
        volume.gain.setValueAtTime(.048, time);
        volume.gain.exponentialRampToValueAtTime(.001, time + .07);
        note.connect(volume).connect(audio.destination);
        note.start(time);
        note.stop(time + .075);
      });
    } catch {
      // Navigation still works when audio is unavailable.
    }
  }

  function update() {
    cards.forEach((card, index) => {
      card.classList.toggle("is-current", index === active);
      if (index === active) card.setAttribute("aria-current", "true");
      else card.removeAttribute("aria-current");
    });
    const channel = channels[active];
    status.textContent = `LEVEL 0${active + 1} — ${channel.label} · ${channel.title}${info ? ` · ${channel.description}` : ""}`;
    infoButton.setAttribute("aria-expanded", String(info));
    muteButton.setAttribute("aria-pressed", String(muted));
    muteButton.textContent = muted ? "开启音效" : "静音";
    root.dataset.screen = selecting ? "channels" : "offer";
    guide.innerHTML = selecting
      ? '<span>红色摇杆 / <kbd>方向键</kbd> 选频道</span><span>黄色按钮 / <kbd>Enter</kbd> 确认</span><span>蓝色按钮 / <kbd>Esc</kbd> 返回</span>'
      : '<span>点击屏幕、黄色按钮或按 <kbd>Enter</kbd> 选择关卡</span>';
    viewer?.setScreen(selecting ? "on" : "off", active, info);
  }

  function showChannels() {
    window.dispatchEvent(new CustomEvent("flora:analytics", {
      detail: { kind: "arcade_interaction", subject: "channel-screen" },
    }));
    window.dispatchEvent(new CustomEvent("flora:analytics", {
      detail: { kind: "lab_start", subject: "arcade-channel-selection" },
    }));
    selecting = true;
    sound("click");
    update();
  }

  function move(x, y) {
    if (!selecting) { showChannels(); return; }
    active = (active + (x || y) + channels.length) % channels.length;
    viewer?.nudge(x, y);
    sound("select");
    update();
  }

  function rememberChannel(index) {
    lastChannel = index;
    returnToSelection = true;
  }

  function openChannel(index) {
    if (confirmTimer) return;
    if (selecting) window.dispatchEvent(new CustomEvent("flora:analytics", {
      detail: { kind: "lab_complete", subject: "arcade-channel-selection" },
    }));
    active = index;
    update();
    viewer?.press("confirm");
    sound("confirm");
    confirmTimer = setTimeout(() => {
      rememberChannel(index);
      window.location.hash = channels[index].href;
    }, motion.matches ? 0 : 135);
  }

  function action(name) {
    switch (name) {
      case "previous":
        move(-1, 0);
        break;
      case "next":
        move(1, 0);
        break;
      case "confirm":
        if (selecting) openChannel(active);
        else { viewer?.press("confirm"); showChannels(); }
        break;
      case "back":
        viewer?.press("back");
        sound("click");
        clearTimeout(confirmTimer);
        confirmTimer = undefined;
        info = false;
        const wasSelecting = selecting;
        selecting = false;
        update();
        if (!wasSelecting && isExhibit()) window.location.hash = "#/home";
        window.scrollTo({ top: 0, behavior: "instant" });
        break;
      case "info":
        viewer?.press("info");
        sound("click");
        info = !info;
        update();
        break;
      case "mute":
        muted = !muted;
        if (audio && muted) void audio.suspend().catch(() => {});
        sound("click");
        update();
        break;
      case "developer":
        sound("click");
        dialog.showModal();
        break;
    }
  }

  function startViewer() {
    if (viewer || viewerLoad) return;
    viewerLoad = import("./cabinet-viewer.js?v=development-1").then(({ createCabinetViewer }) => {
      if (disposed) return;
      viewer = createCabinetViewer(modelHost, channels, { action, move, openChannel, showChannels, motion });
      viewer?.rotateBy(queuedTurn);
      queuedTurn = 0;
      update();
    }).catch(() => {
      if (!disposed) renderStatus.textContent = "3D 街机暂时无法加载，可使用频道菜单。";
    }).finally(() => {
      viewerLoad = undefined;
    });
  }

  const startOnInteraction = { signal: pointers.signal, capture: true };
  canvas.addEventListener("pointerdown", event => {
    if (canvas.dataset.ready || !event.isPrimary || event.button !== 0) return;
    event.stopImmediatePropagation();
    previewDrag = { id: event.pointerId, x: event.clientX };
    canvas.setPointerCapture(event.pointerId);
    canvas.focus({ preventScroll: true });
    startViewer();
  }, startOnInteraction);
  canvas.addEventListener("pointermove", event => {
    if (previewDrag?.id !== event.pointerId) return;
    event.stopImmediatePropagation();
    const distance = event.clientX - previewDrag.x;
    previewDrag.x = event.clientX;
    if (distance) previewDrag.moved = true;
    if (viewer) viewer.rotateBy(distance);
    else queuedTurn += distance;
    previewTurn = Math.max(-25, Math.min(25, previewTurn + distance * .25));
    preview.style.transform = `perspective(900px) rotateY(${previewTurn}deg)`;
  }, startOnInteraction);
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
    canvas.addEventListener(type, event => {
      if (previewDrag?.id !== event.pointerId) return;
      if (type === "pointerup" && previewDrag.moved) window.dispatchEvent(new CustomEvent("flora:analytics", {
        detail: { kind: "arcade_interaction", subject: "rotate" },
      }));
      previewDrag = undefined;
    }, startOnInteraction);
  }

  root.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => action(button.dataset.action));
  });
  cards.forEach((card, index) => card.addEventListener("click", event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openChannel(index);
  }));

  function syncView() {
    const exhibit = isExhibit();
    const next = exhibit ? "exhibit" : "menu";
    if (root.dataset.view === next) return;
    root.dataset.view = next;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (exhibit) {
      startViewer();
      canvas.focus({ preventScroll: true });
    }
  }

  function onKey(event) {
    if (!isExhibit() && event.target !== canvas) return;
    if (dialog.open || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const target = event.target;
    if (!root.contains(target) && target !== document.body) return;
    if (target.closest("input, textarea, select, [contenteditable]")) return;
    if (event.key === "Enter" && target.closest("a, button")) return;
    const direction = directions[event.key];
    if (direction) {
      event.preventDefault();
      move(...direction);
    } else if (event.key === "Enter" || event.key === "Escape") {
      event.preventDefault();
      if (!event.repeat) action(event.key === "Enter" ? "confirm" : "back");
    }
  }

  window.addEventListener("keydown", onKey);
  window.addEventListener("hashchange", syncView);
  syncView();
  if (!isExhibit() && !navigator.connection?.saveData) {
    void preview.decode().catch(() => {}).then(() => {
      if (!disposed) previewTimer = setTimeout(startViewer, 500);
    });
  }
  update();
  return () => {
    disposed = true;
    clearTimeout(previewTimer);
    pointers.abort();
    viewer?.dispose();
    clearTimeout(confirmTimer);
    if (audio) void audio.close().catch(() => {});
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("hashchange", syncView);
    root.replaceChildren();
  };
}
