const skills = [
  { icon: "✥", title: "游戏策划能力", items: ["核心玩法设计", "系统策划", "关卡策划", "任务流程设计", "数值与经济设计", "剧情与叙事设计", "交互体验设计"] },
  { icon: "‹›", title: "软件与开发工具", items: ["Unity", "UE5", "Excel", "PowerPoint", "XMind", "Figma", "Blender", "GPT", "Codex", "Trae"] },
  { icon: "◇", title: "项目落地能力", items: ["策划文档撰写", "流程图设计", "原型搭建", "玩法测试与迭代", "需求拆解", "Bug 跟进", "团队协作"] },
];

const channels = [
  { title: "游戏作品", label: "GAMES", href: "#/projects", theme: "games", description: "游戏项目与开发实录" },
  { title: "游戏策划", label: "DESIGN LAB", href: "#/teardown", theme: "lab", description: "玩法设计、系统研究与作品拆解" },
  { title: "在线简历", label: "RÉSUMÉ", href: "#/resume", theme: "resume", description: "傅秀叶的项目经历与专业能力" },
];

export function mountArcade(root) {
  root.innerHTML = `
    <section class="cabinet-journey" aria-label="FLORA 街机作品集">
      <div class="cabinet-sticky">
        <div class="cabinet-layout">
          <div class="cabinet-copy">
            <p class="cabinet-brand">FLORA <span>傅秀叶</span></p>
            <h1>游戏策划<br><span>与开发.</span></h1>
            <p>从玩法原型、系统策划到关卡落地。把作品集装进一台街机。</p>
            <button type="button" class="cabinet-start">进入展台 <span aria-hidden="true">↓</span></button>
          </div>
          <div class="cabinet-bay">
            <div class="cabinet-model">
              <canvas tabindex="0" aria-label="3D 街机，左右拖动或用左右方向键旋转"></canvas>
              <p class="cabinet-render-status" role="status">正在加载 3D 街机…</p>
              <div class="cabinet-model-controls"><span>左右拖动 · 360°</span><button type="button" class="cabinet-reset">重置视角</button></div>
            </div>
          </div>
        </div>
      </div>
    </section>
    <section class="cabinet-gallery" aria-labelledby="cabinet-gallery-title">
      <div class="cabinet-gallery-inner">
        <h2 id="cabinet-gallery-title">选择游玩频道</h2>
        <div class="channel-deck" aria-label="作品集频道">
          ${channels.map((channel, index) => `
            <article class="channel-card arcade-${channel.theme}" data-channel="${index}">
              <div class="channel-art"><span>${channel.label}</span></div>
              <div class="channel-copy"><h3>${channel.title}</h3><p>${channel.description}</p><a href="${channel.href}">进入${channel.title}</a></div>
            </article>`).join("")}
        </div>
        <div class="channel-controls">
          <button type="button" data-step="-1" aria-label="上一个频道">←</button>
          <output aria-live="polite"></output>
          <button type="button" data-step="1" aria-label="下一个频道">→</button>
        </div>
        <nav class="channel-links" aria-label="直接进入作品集栏目">${channels.map(channel => `<a href="${channel.href}">${channel.title}</a>`).join("")}</nav>
      </div>
    </section>
    <section class="cabinet-skills" aria-label="专业能力">
      ${skills.map(group => `<article><h2><span aria-hidden="true">${group.icon}</span> ${group.title}</h2><ul>${group.items.map(item => `<li>${item}</li>`).join("")}</ul></article>`).join("")}
    </section>`;

  const journey = root.querySelector(".cabinet-journey");
  const gallery = root.querySelector(".cabinet-gallery");
  const cards = [...root.querySelectorAll(".channel-card")];
  const modelHost = root.querySelector(".cabinet-model");
  const status = root.querySelector(".channel-controls output");
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  let active = 0;
  let screen = -1;
  let frame = 0;
  let viewer;
  let disposed = false;
  let progress = 0;
  import("./cabinet-viewer.js?v=horizontal-1").then(({ createCabinetViewer }) => {
    if (disposed) return;
    viewer = createCabinetViewer(modelHost, channels);
    viewer?.setProgress(progress);
    viewer?.setScreen(screen);
  }).catch(() => {
    if (!disposed) modelHost.querySelector(".cabinet-render-status").textContent = "3D 街机暂时无法加载，可继续进入作品展台。";
  });

  function select(index) {
    active = (index + channels.length) % channels.length;
    cards.forEach((card, i) => {
      const offset = (i - active + channels.length) % channels.length;
      card.dataset.position = offset === 2 ? "left" : offset === 1 ? "right" : "center";
      card.querySelector("a").tabIndex = offset ? -1 : 0;
    });
    status.textContent = `${channels[active].title} · ${active + 1} / ${channels.length}`;
  }

  function updateScroll() {
    frame = 0;
    const range = Math.max(1, journey.offsetHeight - journey.firstElementChild.offsetHeight);
    progress = motion.matches ? 0 : Math.max(0, Math.min(1, -journey.getBoundingClientRect().top / range));
    journey.style.setProperty("--cabinet-progress", progress.toFixed(4));
    viewer?.setProgress(progress);
  }

  function onScroll() {
    if (!frame) frame = window.requestAnimationFrame(updateScroll);
  }

  root.querySelector(".cabinet-start").addEventListener("click", () => {
    gallery.scrollIntoView({ behavior: motion.matches ? "instant" : "smooth" });
  });
  root.querySelectorAll("[data-step]").forEach(button => {
    button.addEventListener("click", () => select(active + Number(button.dataset.step)));
  });
  cards.forEach((card, index) => card.addEventListener("click", event => {
    if (index === active) return;
    event.preventDefault();
    select(index);
  }));
  gallery.addEventListener("keydown", event => {
    if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
    event.preventDefault();
    select(active + (event.key === "ArrowLeft" ? -1 : 1));
  });
  const timer = window.setInterval(() => {
    if (motion.matches) return;
    screen = screen === channels.length - 1 ? -1 : screen + 1;
    viewer?.setScreen(screen);
  }, 2700);
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  motion.addEventListener("change", onScroll);
  select(0);
  updateScroll();
  return () => {
    disposed = true;
    viewer?.dispose();
    window.clearInterval(timer);
    window.cancelAnimationFrame(frame);
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
    motion.removeEventListener("change", onScroll);
    root.replaceChildren();
  };
}
