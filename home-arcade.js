const islands = [
  { title: "游戏作品", description: "浏览游戏项目与开发实录。", href: "#/projects", x: 23, y: 52, dockX: 41, dockY: 82, color: "lime", symbol: "✦" },
  { title: "策划研究室", description: "探索玩法、系统与游戏拆解。", href: "#/teardown", x: 53, y: 37, dockX: 53, dockY: 65, color: "lilac", symbol: "◆" },
  { title: "在线简历", description: "查看傅秀叶的个人经历与技能。", href: "#/resume", x: 80, y: 53, dockX: 61, dockY: 82, color: "peach", symbol: "✹" },
];

const skills = [
  { icon: "✥", title: "游戏策划能力", items: ["核心玩法设计", "系统策划", "关卡策划", "任务流程设计", "数值与经济设计", "剧情与叙事设计", "交互体验设计"] },
  { icon: "‹›", title: "软件与开发工具", items: ["Unity", "UE5", "Excel", "PowerPoint", "XMind", "Figma", "Blender", "GPT", "Codex", "Trae"] },
  { icon: "◇", title: "项目落地能力", items: ["策划文档撰写", "流程图设计", "原型搭建", "玩法测试与迭代", "需求拆解", "Bug 跟进", "团队协作"] },
];

export function mountArcade(root) {
  root.innerHTML = `
    <section class="flora-islands" aria-labelledby="island-title">
      <header class="island-heading">
        <div><p>FLORA / 傅秀叶</p><h1 id="island-title">游戏策划与开发</h1></div>
        <p>点击岛屿登船探索。也可以直接打开栏目。</p>
      </header>
      <div class="island-map">
        <button type="button" class="island-water" aria-label="航行地图，使用方向键驾驶小船"></button>
        ${islands.map((island, index) => `
          <button type="button" class="island-pin island-${island.color}" style="--pin-x:${island.x}%;--pin-y:${island.y}%" data-island="${index}" aria-pressed="false">
            <span aria-hidden="true">${island.symbol}</span><b>${island.title}</b>
          </button>`).join("")}
        <div class="island-boat" aria-hidden="true"><i></i></div>
        <aside class="island-arrival" hidden>
          <div role="status"><strong></strong><p></p></div>
          <a>进入栏目 <span aria-hidden="true">↗</span></a>
        </aside>
      </div>
      <nav class="island-shortcuts" aria-label="作品集栏目">
        ${islands.map(island => `<a href="${island.href}"><span class="island-${island.color}" aria-hidden="true">${island.symbol}</span>${island.title}<small aria-hidden="true">↗</small></a>`).join("")}
      </nav>
      <section class="island-skills" aria-label="专业能力">
        ${skills.map(group => `<article><h2><span aria-hidden="true">${group.icon}</span>${group.title}</h2><ul>${group.items.map(item => `<li>${item}</li>`).join("")}</ul></article>`).join("")}
      </section>
    </section>`;

  const water = root.querySelector(".island-water");
  const boat = root.querySelector(".island-boat");
  const arrival = root.querySelector(".island-arrival");
  const pins = [...root.querySelectorAll(".island-pin")];
  let x = 45;
  let y = 87;

  function sail(nextX, nextY) {
    const targetX = Math.max(6, Math.min(94, nextX));
    const targetY = Math.max(30, Math.min(95, nextY));
    if (targetX !== x) boat.dataset.direction = targetX < x ? "left" : "right";
    x = targetX;
    y = targetY;
    boat.style.setProperty("--boat-x", `${x}%`);
    boat.style.setProperty("--boat-y", `${y}%`);
  }

  function clearDestination() {
    pins.forEach(pin => pin.setAttribute("aria-pressed", "false"));
    arrival.hidden = true;
  }

  pins.forEach((pin, index) => pin.addEventListener("click", () => {
    const island = islands[index];
    clearDestination();
    pin.setAttribute("aria-pressed", "true");
    sail(island.dockX, island.dockY);
    arrival.querySelector("strong").textContent = island.title;
    arrival.querySelector("p").textContent = island.description;
    arrival.querySelector("a").href = island.href;
    arrival.hidden = false;
  }));

  water.addEventListener("click", event => {
    if (!event.detail) return;
    const bounds = water.getBoundingClientRect();
    clearDestination();
    sail((event.clientX - bounds.left) / bounds.width * 100, (event.clientY - bounds.top) / bounds.height * 100);
  });

  const arrows = { ArrowUp: [0, -5], ArrowDown: [0, 5], ArrowLeft: [-5, 0], ArrowRight: [5, 0] };
  water.addEventListener("keydown", event => {
    const movement = arrows[event.key];
    if (!movement) return;
    event.preventDefault();
    clearDestination();
    sail(x + movement[0], y + movement[1]);
  });

  return () => root.replaceChildren();
}
