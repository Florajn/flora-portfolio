import { api } from "./api.js";
import { el, spinner, toast } from "./ui.js";
import { renderLogin } from "./views/login.js";
import { renderDashboard } from "./views/dashboard.js";
import { renderList } from "./views/list.js";
import { renderEditor } from "./views/editor.js?v=direction1";
import { renderMedia } from "./views/media.js";
import { renderProfile } from "./views/profile.js";
import { renderSettings } from "./views/settings.js";

const link = document.createElement("link");
link.rel = "stylesheet";
link.href = "/admin/styles.css?v=tag-picker-1";
document.head.append(link);
document.body.classList.add("cms-admin");

const NAV = [
  { id: "overview", label: "管理概览", en: "OVERVIEW", hash: "#/admin/overview" },
  { id: "games", label: "游戏作品", en: "PROJECTS", hash: "#/admin/games" },
  { id: "design", label: "游戏策划", en: "DESIGN", hash: "#/admin/design" },
  { id: "development", label: "游戏开发", en: "DEVELOPMENT", hash: "#/admin/development" },
  { id: "lab", label: "可玩实验室", en: "PLAY LAB", hash: "#/admin/lab" },
  { id: "research", label: "技术研究", en: "RESEARCH", hash: "#/admin/research" },
  { id: "media", label: "素材管理", en: "MEDIA", hash: "#/admin/media" },
  { id: "resume", label: "在线简历", en: "RESUME", hash: "#/admin/resume" },
  { id: "settings", label: "网站设置", en: "SETTINGS", hash: "#/admin/settings" },
];

const LIST_CONFIG = {
  games: {
    kind: "project",
    title: "游戏作品",
    eyebrow: "GAME PROJECTS",
    description: "管理作品集项目：排序、置顶、封面、草稿与发布。",
  },
  design: {
    kind: "design",
    title: "游戏策划",
    eyebrow: "GAME DESIGN",
    description: "概念设计、游戏拆解与设计笔记，支持旧内容 ID 与访问地址。",
  },
  development: {
    kind: "development",
    title: "游戏开发",
    eyebrow: "GAME DEVELOPMENT",
    description: "开发日志与工程实践，包含 AI 美术与技术工作流页面。",
  },
  lab: {
    kind: "development",
    category: "prototype",
    defaultCategory: "prototype",
    title: "可玩实验室",
    eyebrow: "PLAYABLE LAB",
    description: "可玩技术原型（游戏开发 · prototype 分类），前台同步展示。",
  },
  research: {
    kind: "design",
    category: "research",
    defaultCategory: "research",
    title: "技术研究",
    eyebrow: "TECH RESEARCH",
    description: "技术研究长文（游戏策划 · research 分类）。",
  },
};

const root = document.getElementById("root");
let session = null;
let shell = null;
let ui = null;

function parseRoute() {
  const raw = location.hash.replace(/^#\/admin\/?/, "").replace(/\/$/, "");
  const [pathPart, query = ""] = raw.split("?");
  const segments = pathPart.split("/").filter(Boolean);
  return { segments, params: new URLSearchParams(query) };
}

function currentNavId(route) {
  const first = route.segments[0];
  if (!first) return "overview";
  if (first === "edit") {
    const kind = route.segments[1];
    return { project: "games", design: "design", development: "development" }[kind] || "overview";
  }
  return first;
}

function pagesSyncControl() {
  let checking = false;
  const button = el("button", {
    class: "cms-btn cms-btn-ghost cms-btn-xs",
    type: "button",
    onClick: () => refresh(true),
  }, "同步正式站");
  const labels = {
    queued: "等待同步…",
    publishing: "正在同步…",
    submitted: "已提交 GitHub Pages",
    unchanged: "GitHub 内容已是最新",
    failed: "重试同步正式站",
  };

  async function refresh(submit = false) {
    if (checking) return;
    checking = true;
    if (submit) button.disabled = true;
    try {
      const endpoint = "/api/admin/pages-sync";
      const { data } = submit ? await api.post(endpoint) : await api.get(endpoint);
      const busy = data.phase === "queued" || data.phase === "publishing";
      button.textContent = labels[data.phase] || "同步正式站";
      button.title = data.message || "提交后，正式站会在 GitHub Pages 部署完成时更新。";
      button.disabled = busy;
      button.classList.toggle("cms-danger", data.phase === "failed");
      if (submit && data.phase === "failed") toast(data.message, "error");
    } catch (error) {
      button.disabled = false;
      if (submit) toast(error.message, "error");
    } finally {
      checking = false;
    }
  }

  const timer = setInterval(() => {
    if (!button.isConnected) clearInterval(timer);
    else if (!document.hidden) refresh();
  }, 3000);
  refresh();
  return button;
}

function buildShell() {
  const nav = el("nav", { class: "cms-nav", "aria-label": "后台导航" });
  for (const item of NAV) {
    nav.append(el("a", {
      class: "cms-nav-item",
      href: item.hash,
      "data-nav": item.id,
    }, el("span", { class: "cms-nav-label" }, item.label), el("span", { class: "cms-nav-en" }, item.en)));
  }

  const view = el("main", { class: "cms-view", id: "cms-view" });
  const crumb = el("span", { class: "cms-crumb" }, "管理概览");

  const aside = el("aside", { class: "cms-sidebar" },
    el("a", { class: "cms-brand", href: "#/admin/overview" },
      el("span", { class: "cms-brand-mark" }, "FLORA"),
      el("span", { class: "cms-brand-sub" }, "CMS · ADMIN")),
    nav,
    el("div", { class: "cms-sidebar-foot" },
      el("a", { class: "cms-nav-item", href: "/#/home", target: "_blank", rel: "noopener" },
        el("span", { class: "cms-nav-label" }, "查看前台"), el("span", { class: "cms-nav-en" }, "VIEW SITE")),
      el("button", {
        class: "cms-nav-item cms-logout",
        type: "button",
        onClick: async () => {
          await api.post("/api/admin/logout", {}).catch(() => {});
          session = null;
          showLogin();
        },
      }, el("span", { class: "cms-nav-label" }, "退出登录"), el("span", { class: "cms-nav-en" }, "SIGN OUT"))));

  const topbar = el("header", { class: "cms-topbar" },
    el("div", { class: "cms-topbar-left" }, el("span", { class: "cms-topbar-dot" }), crumb),
    el("div", { class: "cms-topbar-right" },
      session?.pagesSync ? pagesSyncControl() : null,
      el("span", { class: "cms-chip cms-chip-long" }, session?.email || ""),
      el("span", { class: "cms-chip" }, session?.mode === "supabase" ? "Supabase" : "Local"),
      el("span", { class: "cms-chip cms-chip-live" }, session?.storage === "r2" ? "R2" : "Local Storage")));

  const body = el("div", { class: "cms-body" }, topbar, view);
  const shellEl = el("div", { class: "cms-shell" }, aside, body);
  return { shell: shellEl, view, nav, crumb };
}

async function renderRoute() {
  if (!ui) return;
  const { view, nav, crumb } = ui;
  const route = parseRoute();
  const activeId = currentNavId(route);
  nav.querySelectorAll(".cms-nav-item").forEach(node => {
    node.classList.toggle("is-active", node.dataset.nav === activeId);
  });

  const ctx = {
    email: session.email,
    mode: session.mode,
    storage: session.storage,
    pagesSync: session.pagesSync,
  };

  const first = route.segments[0];
  try {
    if (!first || first === "overview") {
      crumb.textContent = "管理概览";
      await renderDashboard(view, ctx);
      return;
    }
    if (first === "edit") {
      const kind = route.segments[1];
      const id = route.segments[2] || "new";
      if (!["project", "design", "development"].includes(kind)) {
        view.innerHTML = "";
        view.append(el("p", { class: "cms-error" }, "未知内容类型。"));
        return;
      }
      crumb.textContent = "编辑内容";
      const backMap = { project: "#/admin/games", design: "#/admin/design", development: "#/admin/development" };
      await renderEditor(view, {
        kind,
        id,
        defaultCategory: route.params.get("category") || "",
        onBack: () => { location.hash = backMap[kind] || "#/admin/overview"; },
      });
      return;
    }
    if (LIST_CONFIG[first]) {
      const config = LIST_CONFIG[first];
      crumb.textContent = config.title;
      await renderList(view, config, ctx);
      return;
    }
    if (first === "media") {
      crumb.textContent = "素材管理";
      await renderMedia(view, ctx);
      return;
    }
    if (first === "resume") {
      crumb.textContent = "在线简历";
      await renderProfile(view, ctx);
      return;
    }
    if (first === "settings") {
      crumb.textContent = "网站设置";
      await renderSettings(view, ctx);
      return;
    }
    crumb.textContent = "未找到页面";
    view.innerHTML = "";
    view.append(el("div", { class: "cms-empty" }, el("h3", {}, "页面不存在"), el("a", { class: "cms-btn cms-btn-ghost", href: "#/admin/overview" }, "返回概览")));
  } catch (error) {
    if (error.status === 401) return;
    view.innerHTML = "";
    view.append(el("div", { class: "cms-error-panel" },
      el("h2", {}, "加载失败"),
      el("p", {}, error.message),
      el("button", { class: "cms-btn cms-btn-ghost", type: "button", onClick: renderRoute }, "重试")));
  }
}

function showLogin() {
  shell = null;
  ui = null;
  root.innerHTML = "";
  renderLogin(root, {
    onSuccess: async () => {
      await boot();
      toast("登录成功", "success");
    },
  });
}

async function boot() {
  root.innerHTML = "";
  root.append(spinner("验证管理员身份…"));
  try {
    const result = await api.get("/api/admin/me");
    session = result.data;
    root.innerHTML = "";
    const built = buildShell();
    ui = built;
    shell = built.shell;
    root.append(built.shell);
    if (!location.hash.startsWith("#/admin")) {
      location.hash = "#/admin/overview";
    } else if (location.hash === "#/admin" || location.hash === "#/admin/") {
      location.hash = "#/admin/overview";
    }
    await renderRoute();
  } catch (error) {
    if (error.status === 401) {
      showLogin();
      return;
    }
    root.innerHTML = "";
    root.append(el("div", { class: "cms-error-panel" },
      el("h2", {}, "后台无法连接"),
      el("p", {}, error.message),
      el("p", { class: "cms-muted" }, "请确认服务已启动（npm start），并检查 .env 配置。")));
  }
}

window.addEventListener("hashchange", () => {
  if (!shell) return;
  renderRoute();
  window.scrollTo({ top: 0 });
});

window.addEventListener("cms:unauthorized", () => {
  if (!shell) return;
  showLogin();
});

boot();
