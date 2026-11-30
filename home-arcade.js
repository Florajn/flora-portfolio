const skills = [
  { icon: "✥", title: "游戏策划能力", items: ["核心玩法设计", "系统策划", "关卡策划", "任务流程设计", "数值与经济设计", "剧情与叙事设计", "交互体验设计"] },
  { icon: "‹›", title: "软件与开发工具", items: ["Unity", "UE5", "Excel", "PowerPoint", "XMind", "Figma", "Blender", "GPT", "Codex", "Trae"] },
  { icon: "◇", title: "项目落地能力", items: ["策划文档撰写", "流程图设计", "原型搭建", "玩法测试与迭代", "需求拆解", "Bug 跟进", "团队协作"] },
];

const channels = [
  { title: "在线简历", label: "RESUME", href: "#/resume", theme: "resume", description: "傅秀叶的项目经历与专业能力", image: "/resume-interactive/envelope-front.webp?v=clean" },
  { title: "游戏作品", label: "GAMES", href: "#/projects", theme: "games", description: "游戏项目与开发实录", image: "/images/home-cabinet.webp" },
  { title: "游戏策划", label: "DESIGN LAB", href: "#/teardown", theme: "lab", description: "玩法设计、系统研究与作品拆解", image: "/images/design-lab/category-art.png" },
];

const directions = {
  ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1],
};

const tones = {
  boot: [196, 330, 494], select: [392], confirm: [440, 660, 880], click: [262],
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
            <h1 lang="en">GAME DESIGN<br><span>&amp; DEVELOPMENT</span></h1>
            <p>游戏策划与开发 · 玩法原型、系统设计与关卡制作</p>
            <a class="cabinet-start" href="#/home?arcade=1">进入街机展台</a>
            <nav class="cabinet-main-menu" aria-label="作品集主菜单">
              ${channels.map((channel, index) => `<a href="${channel.href}"><i class="menu-icon arcade-${channel.theme}" aria-hidden="true"></i><span>LEVEL 0${index + 1} / ${channel.label}</span><b>${channel.title}</b></a>`).join("")}
            </nav>
          </div>
          <div class="cabinet-bay">
            <div class="cabinet-exhibit-bar">
              <a href="#/home">返回主菜单</a>
              <h1>街机展台</h1>
              <button type="button" class="cabinet-boot">启动街机</button>
            </div>
            <div class="cabinet-model">
              <canvas tabindex="0" aria-label="3D 街机。拖动机身旋转，方向键选频道，Enter 确认，Escape 返回"></canvas>
              <p class="cabinet-render-status" role="status">正在加载 3D 街机…</p>
              <div class="cabinet-model-controls"><span>拖动机身平转</span><button type="button" class="cabinet-reset">重置视角</button></div>
            </div>
            <p class="cabinet-key-guide"><kbd>↑ ↓ ← →</kbd> 选择 <kbd>Enter</kbd> 确认 <kbd>Esc</kbd> 返回</p>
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
    </dialog>
    <section class="cabinet-skills" aria-label="专业能力">
      ${skills.map(group => `<article><h2><span aria-hidden="true">${group.icon}</span> ${group.title}</h2><ul>${group.items.map(item => `<li>${item}</li>`).join("")}</ul></article>`).join("")}
    </section>`;

  const cards = [...root.querySelectorAll(".channel-card")];
  const modelHost = root.querySelector(".cabinet-model");
  const dialog = root.querySelector(".cabinet-developer");
  const start = root.querySelector(".cabinet-boot");
  const infoButton = root.querySelector('[data-action="info"]');
  const muteButton = root.querySelector('[data-action="mute"]');
  const status = document.createElement("p");
  status.className = "cabinet-selection";
  status.setAttribute("role", "status");
  root.querySelector(".cabinet-bay").append(status);
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const isExhibit = () => window.location.hash === "#/home?arcade=1";
  root.dataset.view = isExhibit() ? "exhibit" : "menu";
  let active = returnToSelection ? lastChannel : 0;
  let power = returnToSelection ? "on" : "off";
  returnToSelection = false;
  let info = false;
  let viewer;
  let audio;
  let bootTimer;
  let confirmTimer;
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
    status.textContent = power === "booting" ? "街机启动中…" : power === "on"
      ? `LEVEL 0${active + 1} — ${channel.label} · ${channel.title}${info ? ` · ${channel.description}` : ""}`
      : "点击投币口启动街机";
    start.textContent = power === "on" ? "操作街机" : "启动街机";
    infoButton.setAttribute("aria-expanded", String(info));
    infoButton.disabled = power !== "on";
    muteButton.setAttribute("aria-pressed", String(muted));
    muteButton.textContent = muted ? "开启音效" : "静音";
    root.dataset.power = power;
    viewer?.setScreen(power, active, info);
  }

  function boot() {
    if (power !== "off") return;
    power = motion.matches ? "on" : "booting";
    sound("boot");
    update();
    if (power === "booting") {
      bootTimer = setTimeout(() => {
        power = "on";
        update();
      }, 400);
    }
  }

  function move(x, y) {
    if (power === "off") boot();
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
      case "boot":
        boot();
        break;
      case "previous":
        move(-1, 0);
        break;
      case "next":
        move(1, 0);
        break;
      case "confirm":
        if (power === "on") openChannel(active);
        else {
          viewer?.press("confirm");
          boot();
        }
        break;
      case "back":
        viewer?.press("back");
        sound("click");
        clearTimeout(bootTimer);
        clearTimeout(confirmTimer);
        confirmTimer = undefined;
        info = false;
        power = "off";
        update();
        if (isExhibit()) window.location.hash = "#/home";
        window.scrollTo({ top: 0, behavior: "instant" });
        break;
      case "info":
        if (power !== "on") break;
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

  import("./cabinet-viewer.js?v=arcade-exhibit-1").then(({ createCabinetViewer }) => {
    if (disposed) return;
    viewer = createCabinetViewer(modelHost, channels, { action, move, openChannel, motion });
    update();
  }).catch(() => {
    if (!disposed) modelHost.querySelector(".cabinet-render-status").textContent = "3D 街机暂时无法加载，可使用下方按钮和频道卡片。";
  });

  start.addEventListener("click", () => {
    boot();
    modelHost.querySelector("canvas").focus({ preventScroll: true });
  });
  root.querySelectorAll("[data-action]").forEach(button => {
    button.addEventListener("click", () => action(button.dataset.action));
  });
  cards.forEach((card, index) => card.addEventListener("click", event => {
    if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    openChannel(index);
  }));

  function syncView() {
    const next = isExhibit() ? "exhibit" : "menu";
    if (root.dataset.view === next) return;
    root.dataset.view = next;
    window.scrollTo({ top: 0, behavior: "instant" });
    if (next === "exhibit") start.focus({ preventScroll: true });
  }

  function onKey(event) {
    if (!isExhibit()) return;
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
  update();
  return () => {
    disposed = true;
    viewer?.dispose();
    clearTimeout(bootTimer);
    clearTimeout(confirmTimer);
    if (audio) void audio.close().catch(() => {});
    window.removeEventListener("keydown", onKey);
    window.removeEventListener("hashchange", syncView);
    root.replaceChildren();
  };
}
