import * as THREE from "./vendor/three.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";

const cabinetParts = ["00", "01", "02"];
async function loadUploadedCabinet(signal) {
  const parts = await Promise.all(cabinetParts.map(async part => {
    const response = await fetch(`/models/arcade-upload.glb.gz.${part}`, { signal });
    if (!response.ok) throw new Error(`Cabinet part ${part} returned ${response.status}`);
    return response.arrayBuffer();
  }));
  const stream = new Blob(parts).stream().pipeThrough(new DecompressionStream("gzip"));
  const data = await new Response(stream).arrayBuffer();
  signal.throwIfAborted();
  return new GLTFLoader().parseAsync(data, "/models/");
}

const buttons = {
  back: ["Button_01_Blue_Cap", "COL_Button_01"],
  confirm: ["Button_02_Yellow_Cap", "COL_Button_02", "Button_07_Yellow_Cap", "COL_Button_07", "Button_11_Yellow_Cap", "COL_Button_11", "Button_12_Yellow_Cap", "COL_Button_12"],
  info: ["Button_03_Green_Cap", "COL_Button_03", "Button_06_Green_Cap", "COL_Button_06", "Button_09_Green_Cap", "COL_Button_09"],
};

export function createCabinetViewer(host, channels, controls) {
  const cardWidth = (596 - 12 * (channels.length - 1)) / channels.length;
  const screenCards = channels.map((_, index) => ({ x: 22 + index * (cardWidth + 12), y: 110, width: cardWidth, height: 188 }));
  const canvas = host.querySelector("canvas");
  const feedback = host.querySelector(".cabinet-render-status");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    feedback.textContent = "当前浏览器无法显示 3D 模型，可使用下方按钮和频道卡片。";
    return null;
  }
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.33;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(32, 1, .08, 40);
  const pivot = new THREE.Group();
  scene.add(pivot, new THREE.HemisphereLight(0xcbdcff, 0x554060, 2.2));
  function light(color, intensity, position) {
    const source = new THREE.DirectionalLight(color, intensity);
    source.position.set(...position);
    scene.add(source);
  }
  light(0xf4f4ff, 4.3, [2.4, 4, 5]);
  light(0x8f9cff, 2.4, [-4, 2, -3]);
  light(0x9bff55, 1.8, [3, 1, -2]);

  const display = document.createElement("canvas");
  display.width = 640;
  display.height = 400;
  const paint = display.getContext("2d");
  const displayTexture = new THREE.CanvasTexture(display);
  displayTexture.colorSpace = THREE.SRGBColorSpace;
  displayTexture.flipY = false;
  const displayMaterial = new THREE.MeshBasicMaterial({ map: displayTexture, toneMapped: false });
  let model;
  let screen;
  let originalScreen;
  let destroyed = false;
  let angle = -.22;
  const request = new AbortController();
  const listenerOptions = { signal: request.signal };
  let drag = null;
  let power = "off";
  let index = 0;
  let info = false;
  let bootStart = 0;
  let frame = 0;
  let lastFrame = 0;
  let joystick;
  let stickX = 0;
  let stickY = 0;
  let releaseStick = 0;
  let width = 0;
  let height = 0;
  const caps = new Map();
  const pressedUntil = new Map();
  const hitParts = new Map();
  const pickable = [];
  const ray = new THREE.Raycaster();
  const pointer = new THREE.Vector2();
  const images = channels.map(channel => {
    const image = new Image();
    image.onload = () => { if (!destroyed) refresh(); };
    if (channel.image) image.src = channel.image;
    return image;
  });

  function render() {
    renderer.render(scene, camera);
  }

  function layout() {
    const view = host.getBoundingClientRect();
    if (view.width < 1 || view.height < 1 || (width === view.width && height === view.height)) return;
    width = view.width;
    height = view.height;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.fov = camera.aspect < .8 ? 36 : 32;
    camera.position.set(0, 1.54, Math.max(6.65, 3.15 / camera.aspect));
    camera.lookAt(0, 1.54, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    render();
  }

  function refresh(now = performance.now()) {
    if (!screen) return;
    screen.material = power === "off" ? originalScreen : displayMaterial;
    if (power !== "off") {
      paint.fillStyle = "#090f0c";
      paint.fillRect(0, 0, 640, 400);
      if (power === "booting") {
        const progress = Math.min(1, (now - bootStart) / 400);
        paint.fillStyle = "#d1ff52";
        paint.shadowColor = "#d1ff52";
        paint.shadowBlur = 18;
        const length = Math.min(640, 30 + progress * 660);
        paint.fillRect((640 - length) / 2, 199, length, 2 + progress * 9);
        paint.shadowBlur = 0;
      } else {
        paint.textAlign = "center";
        paint.fillStyle = "#e7f1df";
        paint.font = "bold 28px system-ui, sans-serif";
        paint.fillText("选择游戏频道", 320, 65);
        screenCards.forEach(({ x, y, width, height }, item) => {
          const channel = channels[item];
          const selected = item === index;
          paint.save();
          paint.translate(x + width / 2, y + height / 2);
          paint.translate(-width / 2, -height / 2);
          paint.globalAlpha = selected ? 1 : .58;
          paint.fillStyle = "#18241e";
          paint.fillRect(0, 0, width, height);
          const image = images[item];
          if (image.naturalWidth) {
            const scale = Math.max(width / image.naturalWidth, 105 / image.naturalHeight);
            paint.save();
            paint.beginPath();
            paint.rect(0, 0, width, 105);
            paint.clip();
            const w = image.naturalWidth * scale;
            const h = image.naturalHeight * scale;
            paint.drawImage(image, (width - w) / 2, (105 - h) / 2, w, h);
            paint.restore();
          } else if (!channel.image) {
            paint.fillStyle = "#c8ff00";
            paint.font = "bold 36px monospace";
            paint.fillText("</>", width / 2, 65);
          }
          paint.strokeStyle = selected ? "#d1ff52" : "#687870";
          paint.lineWidth = selected ? 4 : 2;
          paint.strokeRect(0, 0, width, height);
          paint.fillStyle = selected ? "#d1ff52" : "#edf5ea";
          paint.font = "bold 16px monospace";
          paint.fillText(`LEVEL 0${item + 1}`, width / 2, 130);
          paint.font = "bold 21px system-ui, sans-serif";
          paint.fillText(channel.label, width / 2, 155, width - 14);
          paint.font = "17px system-ui, sans-serif";
          paint.fillText(channel.title, width / 2, 177);
          paint.restore();
        });
        paint.fillStyle = "#d5e4d6";
        paint.font = "22px system-ui, sans-serif";
        paint.fillText(info ? channels[index].description : "摇杆选择 · 黄色按钮确认", 320, 354);
      }
      displayTexture.needsUpdate = true;
    }
    render();
  }

  function animate(now) {
    frame = 0;
    const elapsed = lastFrame ? now - lastFrame : 17;
    lastFrame = now;
    const fraction = controls.motion.matches ? 1 : 1 - Math.exp(-elapsed / 26);
    let moving = false;
    if (joystick) {
      const x = now < releaseStick ? stickY * .23 : 0;
      const z = now < releaseStick ? -stickX * .23 : 0;
      joystick.rotation.x = THREE.MathUtils.lerp(joystick.rotation.x, x, fraction);
      joystick.rotation.z = THREE.MathUtils.lerp(joystick.rotation.z, z, fraction);
      moving = Math.abs(joystick.rotation.x - x) + Math.abs(joystick.rotation.z - z) > .001;
    }
    caps.forEach(({ mesh, rest }) => {
      const down = now < (pressedUntil.get(mesh) ?? 0);
      const y = rest - (down ? .008 : 0);
      mesh.position.y = THREE.MathUtils.lerp(mesh.position.y, y, fraction);
      moving ||= down || Math.abs(mesh.position.y - y) > .0001;
    });
    if (power === "booting") refresh(now);
    else render();
    if (moving || (Number.isFinite(releaseStick) && now < releaseStick) || power === "booting") schedule();
    else lastFrame = 0;
  }

  function schedule() {
    if (!frame) frame = requestAnimationFrame(animate);
  }

  function tilt(x, y, until) {
    stickX = x;
    stickY = y;
    releaseStick = until;
    schedule();
  }

  function press(action) {
    const hitName = drag?.target?.object?.name;
    const cap = caps.get(hitParts.get(hitName) === action ? hitName : buttons[action][0]);
    if (!cap) return;
    cap.mesh.position.y = cap.rest - .008;
    pressedUntil.set(cap.mesh, performance.now() + 93);
    render();
    schedule();
  }

  function setScreen(nextPower, nextIndex, nextInfo) {
    if (nextPower === "booting" && power !== nextPower) bootStart = performance.now();
    power = nextPower;
    index = nextIndex;
    info = nextInfo;
    refresh();
    if (power === "booting" && screen) schedule();
  }

  function unload(object) {
    const materials = new Set();
    const maps = new Set();
    object.traverse(child => {
      child.geometry?.dispose();
      if (!child.material) return;
      materials.add(child.material);
      Object.values(child.material).forEach(value => { if (value?.isTexture) maps.add(value); });
    });
    if (originalScreen) {
      materials.add(originalScreen);
      Object.values(originalScreen).forEach(value => { if (value?.isTexture) maps.add(value); });
    }
    maps.forEach(texture => texture.dispose());
    materials.forEach(material => material.dispose());
  }

  loadUploadedCabinet(request.signal).then(gltf => {
    if (destroyed) { unload(gltf.scene); return; }
    model = gltf.scene;
    const studioFloor = model.getObjectByName("Studio_White_Shadow_Catcher");
    if (studioFloor) {
      studioFloor.removeFromParent();
      unload(studioFloor);
    }
    const glass = model.getObjectByName("CRT_Glass");
    if (glass?.material) {
      glass.material.transparent = true;
      glass.material.opacity = .12;
      glass.material.depthWrite = false;
    }
    const bounds = new THREE.Box3().setFromObject(model);
    const center = bounds.getCenter(new THREE.Vector3());
    const scale = 3.08 / (bounds.max.y - bounds.min.y);
    model.scale.setScalar(scale);
    model.position.copy(center.multiplyScalar(-scale));
    pivot.position.y = 1.54;
    pivot.add(model);
    joystick = model.getObjectByName("Joystick_Pivot");
    for (const [action, names] of Object.entries(buttons)) {
      for (let i = 0; i < names.length; i += 2) {
        const mesh = model.getObjectByName(names[i]);
        if (!mesh) continue;
        const cap = { mesh, rest: mesh.position.y };
        for (const name of names.slice(i, i + 2)) {
          caps.set(name, cap);
          hitParts.set(name, action);
        }
      }
    }
    model.traverse(node => {
      if (!node.isMesh) return;
      const { name } = node;
      if (name === "CRT_Glass" || name === "COL_Coin_Door") return;
      if (/^(?:Joystick_(?:Red_Ball|Chrome_Shaft|Rubber_Boot)|COL_Joystick_Ball)$/.test(name)) hitParts.set(name, "stick");
      if (/^(?:Side_Panel_|Side_Neon_)/.test(name)) hitParts.set(name, "developer");
      if (name === "Lower_Decorative_Kick_Plate" || name.startsWith("Front_Vent_")) hitParts.set(name, "mute");
      if (name === "Game_Display") hitParts.set(name, "screen");
      pickable.push(node);
    });
    screen = model.getObjectByName("Game_Display");
    originalScreen = screen?.material;
    feedback.hidden = true;
    canvas.dataset.ready = "true";
    pivot.rotation.y = angle;
    layout();
    refresh();
    if (power === "booting") schedule();
  }).catch(() => {
    if (!destroyed) feedback.textContent = "3D 模型加载失败，可使用下方按钮和频道卡片。";
  });

  function hit(event) {
    if (!model) return null;
    const rect = canvas.getBoundingClientRect();
    pointer.set((event.clientX - rect.left) / rect.width * 2 - 1, 1 - (event.clientY - rect.top) / rect.height * 2);
    ray.setFromCamera(pointer, camera);
    return ray.intersectObjects(pickable, false)[0] ?? null;
  }

  function reset() {
    pivot.rotation.y = angle = -.22;
    render();
  }

  function rotateBy(pixels) {
    angle += pixels * .011;
    pivot.rotation.y = angle;
    if (model) schedule();
  }

  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || drag) return;
    const target = hit(event);
    const action = hitParts.get(target?.object.name);
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, angle, target, action, moved: false, direction: "" };
    canvas.focus({ preventScroll: true });
    canvas.setPointerCapture(event.pointerId);
  }, listenerOptions);

  canvas.addEventListener("pointermove", event => {
    if (!drag) {
      canvas.style.cursor = hitParts.has(hit(event)?.object.name) ? "pointer" : "";
      return;
    }
    if (event.pointerId !== drag.id) return;
    const x = event.clientX - drag.x;
    const y = event.clientY - drag.y;
    if (Math.hypot(x, y) > 5) drag.moved = true;
    if (drag.action === "stick") {
      const limit = 26;
      const clamp = value => THREE.MathUtils.clamp(value / limit, -1, 1);
      if (Math.hypot(x, y) >= 13) {
        const dx = Math.abs(x) >= Math.abs(y) ? Math.sign(x) : 0;
        const dy = dx ? 0 : Math.sign(y);
        const direction = `${dx},${dy}`;
        if (direction !== drag.direction) {
          drag.direction = direction;
          controls.move(dx, dy);
        }
      } else if (Math.hypot(x, y) < 7) drag.direction = "";
      tilt(clamp(x), clamp(y), Infinity);
      return;
    }
    if (drag.moved) {
      canvas.classList.add("is-dragging");
      pivot.rotation.y = angle = drag.angle + x * .011;
      schedule();
    }
  }, listenerOptions);

  function endDrag(event) {
    if (event.pointerId !== drag?.id) return;
    if (event.type === "pointerup" && drag.moved) window.dispatchEvent(new CustomEvent("flora:analytics", {
      detail: { kind: "arcade_interaction", subject: drag.action === "stick" ? "joystick" : "rotate" },
    }));
    if (drag.action === "stick") {
      tilt(0, 0, 0);
      if (!drag.moved && event.type === "pointerup") controls.move(1, 0);
    } else if (!drag.moved && event.type === "pointerup" && drag.action) {
      if (drag.action === "screen") {
        const uv = drag.target.uv;
        const item = screenCards.findIndex(card => uv.x * 640 >= card.x && uv.x * 640 <= card.x + card.width &&
          uv.y * 400 >= card.y && uv.y * 400 <= card.y + card.height);
        if (power === "off") controls.showChannels();
        else if (power === "on" && item >= 0) controls.openChannel(item);
      } else {
        controls.action(drag.action);
      }
    }
    drag = null;
    canvas.classList.remove("is-dragging");
  }

  canvas.addEventListener("pointerup", endDrag, listenerOptions);
  canvas.addEventListener("pointercancel", endDrag, listenerOptions);
  canvas.addEventListener("lostpointercapture", endDrag, listenerOptions);
  canvas.addEventListener("keydown", event => {
    if (event.key !== "Home") return;
    event.preventDefault();
    reset();
  }, listenerOptions);
  host.querySelector(".cabinet-reset").addEventListener("click", reset, listenerOptions);
  const resize = new ResizeObserver(layout);
  resize.observe(host);

  return {
    setScreen,
    press,
    rotateBy,
    nudge(x, y) { tilt(x, y, performance.now() + 125); },
    dispose() {
      destroyed = true;
      cancelAnimationFrame(frame);
      request.abort();
      resize.disconnect();
      if (model) unload(model);
      displayTexture.dispose();
      displayMaterial.dispose();
      renderer.dispose();
    },
  };
}
