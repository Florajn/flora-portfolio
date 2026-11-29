import * as THREE from "./vendor/three.min.js";
import { GLTFLoader } from "./vendor/GLTFLoader.js";

const palettes = [["#263b20", "#101a13"], ["#254b83", "#161a31"], ["#703969", "#251225"]];

export function createCabinetViewer(host, channels) {
  const canvas = host.querySelector("canvas");
  const feedback = host.querySelector(".cabinet-render-status");
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch {
    feedback.textContent = "当前浏览器无法显示 3D 模型，可继续进入作品展台。";
    return null;
  }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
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
  let pitch = 0;
  let drag = null;
  let progress = 0;
  let index = -1;

  function render() {
    const view = host.getBoundingClientRect();
    if (view.width < 1 || view.height < 1) return;
    renderer.setSize(view.width, view.height, false);
    camera.aspect = view.width / view.height;
    camera.fov = (camera.aspect < .8 ? 36 : 32) - progress * 13;
    camera.position.set(0, 1.92 + progress * .27, 6.65 - progress * 2.05);
    camera.lookAt(0, 1.58 + progress * .60, 0);
    camera.updateProjectionMatrix();
    pivot.rotation.set(pitch, angle, 0, "YXZ");
    renderer.render(scene, camera);
  }

  function setScreen(next) {
    index = next;
    if (!screen) return;
    screen.material = next < 0 ? originalScreen : displayMaterial;
    if (next >= 0) {
      const gradient = paint.createRadialGradient(328, 130, 12, 320, 200, 380);
      palettes[next].forEach((color, i) => gradient.addColorStop(i, color));
      paint.fillStyle = gradient;
      paint.fillRect(0, 0, 640, 400);
      paint.fillStyle = "#0003";
      for (let y = 0; y < 400; y += 5) paint.fillRect(0, y, 640, 1);
      paint.textAlign = "center";
      paint.fillStyle = "#d1ff52";
      paint.font = "800 24px monospace";
      paint.fillText(channels[next].label, 320, 151);
      paint.fillStyle = "#fff";
      paint.font = "900 62px system-ui, sans-serif";
      paint.fillText(channels[next].title, 320, 237);
      displayTexture.needsUpdate = true;
    }
    render();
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

  new GLTFLoader().load("/models/flora-cabinet.glb", gltf => {
    if (destroyed) { unload(gltf.scene); return; }
    model = gltf.scene;
    model.position.y = -1.58;
    pivot.position.y = 1.58;
    pivot.add(model);
    screen = model.getObjectByName("ArcadeScreen");
    originalScreen = screen?.material;
    feedback.hidden = true;
    canvas.dataset.ready = "true";
    setScreen(index);
  }, undefined, () => {
    if (!destroyed) feedback.textContent = "3D 模型加载失败，可继续进入作品展台。";
  });

  function rotate(delta) {
    angle += delta;
    render();
  }
  function reset() {
    angle = -.22;
    pitch = 0;
    render();
  }
  canvas.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0) return;
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, angle, pitch };
    canvas.setPointerCapture(event.pointerId);
    canvas.classList.add("is-dragging");
  });
  canvas.addEventListener("pointermove", event => {
    if (event.pointerId !== drag?.id) return;
    angle = drag.angle + (event.clientX - drag.x) * .011;
    pitch = THREE.MathUtils.clamp(drag.pitch + (event.clientY - drag.y) * .008, -.48, .55);
    render();
  });
  function endDrag(event) {
    if (event.pointerId !== drag?.id) return;
    drag = null;
    canvas.classList.remove("is-dragging");
  }
  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);
  canvas.addEventListener("lostpointercapture", endDrag);
  canvas.addEventListener("keydown", event => {
    if (!["ArrowLeft", "ArrowRight", "Home"].includes(event.key)) return;
    event.preventDefault();
    if (event.key === "Home") reset();
    else rotate(event.key === "ArrowLeft" ? -.32 : .32);
  });
  host.querySelector(".cabinet-reset").addEventListener("click", reset);
  const resize = new ResizeObserver(render);
  resize.observe(host);

  return {
    setScreen,
    setProgress(value) { if (progress !== value) { progress = value; render(); } },
    dispose() {
      destroyed = true;
      resize.disconnect();
      if (model) unload(model);
      displayTexture.dispose();
      displayMaterial.dispose();
      renderer.dispose();
    },
  };
}
