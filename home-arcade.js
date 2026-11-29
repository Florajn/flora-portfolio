const stages = [
  { title: "游戏作品", subtitle: "项目与开发实录", path: "#/projects", color: "lime", x: 3, y: 4 },
  { title: "策划研究室", subtitle: "玩法、系统与设计拆解", path: "#/teardown", color: "violet", x: 8, y: 2 },
  { title: "在线简历", subtitle: "个人经历与技能", path: "#/resume", color: "orange", x: 12, y: 5 },
];

const map = [
  "~~~~~~~~~~~~~~~~",
  "~~~~~~.....~~~~~",
  "~~~~~.......~~~~",
  "~~..........~~~~",
  "~.............~~",
  "~..............~",
  "~..............~",
  "~~~............~",
  "~~~~~......~~~~~",
  "~~~~~~~~~~~~~~~~",
];
const rocks = new Set(["6,1", "10,1", "5,2", "2,3", "11,3", "1,4", "14,5", "1,6", "4,7", "13,7", "10,8"]);
const cartridges = [[4, 5], [9, 3], [11, 6]];
const colors = ["#d9ff56", "#c8a4ff", "#ffc08c"];
const moves = {
  arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1],
  arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0],
};

export function mountArcade(root) {
  root.innerHTML = `
    <section class="arcade-shell" aria-labelledby="arcade-title">
      <div class="arcade-console">
        <div class="arcade-intro">
          <p class="arcade-name"><span></span> FLORA / 傅秀叶</p>
          <h1 id="arcade-title">游戏策划<span>与开发</span></h1>
          <p class="arcade-description">从玩法原型、系统设计到 Unity 关卡落地。来试玩我的作品集地图，或直接进入你感兴趣的关卡。</p>
          <button class="arcade-start" type="button">▶&nbsp; 开始试玩</button>
        </div>
        <div class="arcade-player">
          <div class="arcade-hud"><span>关卡选择</span><output aria-live="polite">卡带 0 / 3</output></div>
          <canvas width="512" height="320" tabindex="0" aria-label="作品集地图。方向键或 WASD 移动，走到传送门后按 Enter 进入。"></canvas>
          <div class="arcade-controls">
            <div class="arcade-dpad" aria-label="方向控制">
              <button type="button" data-move="arrowleft" aria-label="向左">←</button>
              <button type="button" data-move="arrowup" aria-label="向上">↑</button>
              <button type="button" data-move="arrowdown" aria-label="向下">↓</button>
              <button type="button" data-move="arrowright" aria-label="向右">→</button>
            </div>
            <button class="arcade-reset" type="button" aria-label="重置地图">重置</button>
          </div>
          <div class="arcade-status"><p role="status">收集 3 张卡带，探索传送门。</p><a class="arcade-enter" hidden>进入</a></div>
        </div>
      </div>
      <nav class="arcade-stages" aria-label="作品集关卡">
        ${stages.map(stage => `
          <a href="${stage.path}" class="arcade-stage arcade-${stage.color}">
            <span class="arcade-stage-icon" aria-hidden="true"><i></i></span>
            <span><strong>${stage.title}</strong><small>${stage.subtitle}</small></span><b aria-hidden="true">↗</b>
          </a>`).join("")}
      </nav>
    </section>`;

  const canvas = root.querySelector("canvas");
  const ctx = canvas.getContext("2d");
  const status = root.querySelector('[role="status"]');
  const counter = root.querySelector("output");
  const enter = root.querySelector(".arcade-enter");
  const start = root.querySelector(".arcade-start");
  let x = 7;
  let y = 7;
  let facing = 1;
  let activeStage;
  const collected = new Set();

  const rect = (color, x, y, width, height) => {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, width, height);
  };

  function drawTile(tile, column, row) {
    const left = column * 32;
    const top = row * 32;
    const pattern = (column * 17 + row * 31) % 23;
    if (tile === "~") {
      rect("#161330", left, top, 32, 32);
      rect("#27224a", left + pattern, top + 11, 8, 1);
      rect("#393264", left + (pattern + 9) % 23, top + 24, 5, 1);
      return;
    }
    const edge = map[row + 1]?.[column] === "~";
    rect((column + row) % 2 ? "#383358" : "#3e385f", left, top, 32, 32);
    rect("#49436c", left + 2, top + 2, 27, 1);
    rect("#514975", left + pattern + 2, top + 13, 3, 2);
    rect("#302b50", left + (pattern + 13) % 23 + 2, top + 23, 5, 2);
    if (edge) {
      rect("#282340", left, top + 26, 32, 6);
      rect("#665a91", left, top + 25, 32, 2);
    }
    if (rocks.has(`${column},${row}`)) {
      rect("#292641", left + 7, top + 20, 21, 7);
      rect("#7970a0", left + 7, top + 10, 18, 12);
      rect("#a297c4", left + 10, top + 6, 12, 6);
      rect("#534c77", left + 20, top + 13, 5, 9);
      rect("#ded4f5", left + 9, top + 12, 5, 2);
    }
  }

  function draw() {
    map.forEach((row, rowIndex) => [...row].forEach((tile, column) => drawTile(tile, column, rowIndex)));
    stages.forEach((stage, index) => {
      const left = stage.x * 32;
      const top = stage.y * 32;
      const color = colors[index];
      rect("#211c3a", left + 1, top + 23, 30, 6);
      rect(color, left + 4, top + 20, 24, 4);
      rect(color, left + 6, top + 1, 20, 18);
      rect("#201c36", left + 9, top + 4, 14, 13);
      rect(color, left + 14, top + 7, 4, 7);
    });
    cartridges.forEach(([column, row], index) => {
      if (collected.has(index)) return;
      const left = column * 32;
      const top = row * 32;
      rect("#22203a", left + 7, top + 22, 18, 4);
      rect("#f8a960", left + 10, top + 9, 12, 13);
      rect("#fff3a1", left + 12, top + 7, 8, 11);
      rect("#8f5459", left + 13, top + 19, 6, 2);
    });
    const left = x * 32;
    const top = y * 32;
    rect("#1b1930", left + 4, top + 24, 24, 4);
    rect("#739646", left + 10, top + 16, 12, 10);
    rect("#f1fdbc", left + 8, top + 5, 16, 14);
    rect("#d9ff56", left + 6, top + 9, 20, 7);
    rect("#222736", left + (facing === 1 ? 14 : 9), top + 10, 9, 5);
    rect("#fff", left + (facing === 1 ? 20 : 10), top + 10, 2, 2);
  }

  function move(dx, dy) {
    const nextX = x + dx;
    const nextY = y + dy;
    if (!map[nextY] || map[nextY][nextX] !== "." || rocks.has(`${nextX},${nextY}`)) return;
    x = nextX;
    y = nextY;
    facing = dx || facing;
    const cartridge = cartridges.findIndex(([column, row]) => x === column && y === row);
    const pickedUp = cartridge !== -1 && !collected.has(cartridge);
    if (pickedUp) {
      collected.add(cartridge);
      counter.textContent = `卡带 ${collected.size} / 3`;
    }
    activeStage = stages.find(stage => stage.x === x && stage.y === y);
    enter.hidden = !activeStage;
    if (activeStage) {
      enter.href = activeStage.path;
      enter.textContent = `进入${activeStage.title}`;
      status.textContent = "传送门已就绪";
    } else {
      status.textContent = collected.size === 3 ? "全部卡带已收集！" :
        pickedUp ? "找到一张卡带！" : "收集 3 张卡带，探索传送门。";
    }
    draw();
  }

  start.addEventListener("click", () => {
    canvas.focus();
    status.textContent = "方向键或 WASD 移动，Enter 进入传送门。";
  });
  root.querySelectorAll("[data-move]").forEach(button => {
    button.addEventListener("click", () => move(...moves[button.dataset.move]));
  });
  root.querySelector(".arcade-reset").addEventListener("click", () => {
    x = 7;
    y = 7;
    facing = 1;
    activeStage = undefined;
    collected.clear();
    counter.textContent = "卡带 0 / 3";
    status.textContent = "收集 3 张卡带，探索传送门。";
    enter.hidden = true;
    draw();
    canvas.focus();
  });
  canvas.addEventListener("keydown", event => {
    const direction = moves[event.key.toLowerCase()];
    if (direction) {
      event.preventDefault();
      move(...direction);
    } else if (event.key === "Enter" && activeStage) {
      event.preventDefault();
      enter.click();
    }
  });
  draw();
  return () => root.replaceChildren();
}
