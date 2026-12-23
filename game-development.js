import { categories, statuses } from "./game-development-taxonomy.js";
import { renderBlocks } from "./shared/blocks.js?v=img2";
import { isStaticContentHost, publicImageProps } from "./shared/public-media.js?v=img2";
import "./shared/attachment-preview.js?v=media-3";

import { inventoryProject } from "./lab/inventory/catalog.js?v=subjects";
import { valleyProject } from "./lab/lost-valley/catalog.js?v=subjects";
import { labProject } from "./lab/extraction/catalog.js?v=subjects";
import { motionProject } from "./lab/ui-motion/catalog.js?v=subjects";
import { responsiveUILab } from "./lab/responsive-ui/catalog.js?v=subjects";
import { pbrProject } from "./lab/pbr/catalog.js?v=subjects";

const localLabs = [inventoryProject, pbrProject, motionProject, responsiveUILab, valleyProject, labProject];
const basePath = "/development";
const projectId = /^[a-f0-9-]{36}$/i;
const endpointMeta = document.querySelector('meta[name="flora-development-endpoint"]')?.content;
const hasConfiguredEndpoint = endpointMeta && endpointMeta !== "/";
const endpoint = hasConfiguredEndpoint ? endpointMeta : location.origin;
const staticContent = !hasConfiguredEndpoint && isStaticContentHost();
const gridImageSizes = "(max-width: 540px) calc(100vw - 48px), (max-width: 1023px) 46vw, 24vw";
const content = new Map();
const lifetime = 15_000;
function categoryGroup(category) {
  return category === "game-ai" ? "gameplay" : category;
}

const publicCategories = { ...categories, gameplay: "游戏功能与 AI" };
const visibleCategories = Object.entries(publicCategories).filter(([value]) =>
  value !== "ai-assisted" && categoryGroup(value) === value);
const categoryCards = {
  gameplay: ["GAMEPLAY, SYSTEMS & AI", "玩法交互、核心系统与游戏内 AI", "#ff4594"],
  "art-workflow": ["ART & TECH WORKFLOW", "AI 美术、资产制作与自动化流程", "#d38af4"],
  prototype: ["PLAYABLE PROTOTYPES", "可操作的机制与技术原型", "#fff551"],
  engineering: ["TESTING & OPTIMIZATION", "工程测试、性能分析与迭代", "#7ce8bb"],
  "technical-art": ["TECHNICAL ART", "实时渲染、程序化生成与技术美术工具。", "#FF983E"],
};

const categoryArt = {
  "technical-art": "/images/game-development/technical-art.svg",
};

function projectCategoryLabel(project) {
  const label = publicCategories[categoryGroup(project.category)];
  return project.category === "technical-art" && project.projectType ? label + " · " + project.projectType : label;
}

function projectTags(project) {
  return Array.isArray(project?.tags) ? project.tags.filter(Boolean) : [];
}

function mediaUrl(value) {
  if (!value) return undefined;
  try {
    const address = new URL(value, location.origin);
    if (address.protocol === "https:" || address.origin === location.origin) return address.href;
  } catch {}
  return undefined;
}

function playable(project) {
  const game = project?.game;
  return Boolean(game?.enabled && (game.playUrl || game.buildId));
}

function playHref(project) {
  if (localLabs.includes(project)) return project.game.playUrl;
  return "/play.html?id=" + encodeURIComponent(project.id);
}

function gameTags(project) {
  const game = project?.game;
  return game?.tags || project?.stack || "";
}

let staticProjects;

/** 纯静态部署（GitHub Pages）没有 CMS 接口时，读取导出好的 data/development.json。 */
async function loadStaticDevelopments() {
  staticProjects = staticProjects || fetch("/data/development.json?v=" + Date.now(), { credentials: "omit" })
    .then(response => {
      if (!response.ok) throw new Error("静态数据不可用。");
      return response.json();
    })
    .then(data => (Array.isArray(data) ? data : data.projects || []))
    .catch(error => {
      staticProjects = undefined;
      throw error;
    });
  return staticProjects;
}

async function getContent(id, signal) {
  const lab = localLabs.find(item => item.id === id);
  if (lab) return lab;
  if (id && !projectId.test(id)) return null;
  const path = "/api/public/development" + (id ? "/" + id : "");
  const cached = content.get(path);
  if (cached && Date.now() < cached.expires) return cached.data;
  if (!staticContent) {
    try {
      if (!endpoint) throw new Error("项目服务未配置。");
      const response = await fetch(new URL(path, endpoint), { signal, credentials: "omit" });
      if (!response.ok) throw new Error("项目读取失败。");
      const data = await response.json();
      if (content.size >= 32) content.delete(content.keys().next().value);
      content.set(path, { data, expires: Date.now() + lifetime });
      return data;
    } catch (error) {
      if (signal?.aborted) throw error;
    }
  }
  const projects = await loadStaticDevelopments();
  if (id) return projects.find(project => String(project.id) === id) || null;
  return {
    projects: projects.map(project => ({
      id: project.id,
      title: project.title,
      summary: project.summary,
      category: project.category,
      status: project.status,
      cover: project.cover,
      pinned: Boolean(project.pinned),
      projectType: project.projectType || "",
      tags: Array.isArray(project.tags) ? project.tags : [],
      game: project.game,
    })),
  };
}

export default function Development({ react, Link, Hero, Video, id, requestedCategory, chooseCategory }) {
  const h = react.createElement;
  const filterBar = react.useRef(null);
  const [request, setRequest] = react.useState(0);
  const [loaded, setLoaded] = react.useState(null);
  const key = (id || "catalog") + ":" + request;
  const current = loaded?.key === key ? loaded : null;
  const category = Object.hasOwn(categories, requestedCategory) ? categoryGroup(requestedCategory) : "";
  const query = category ? "?category=" + category : "";

  react.useEffect(() => {
    const controller = new AbortController();
    getContent(id, controller.signal).then(data => {
      if (!controller.signal.aborted) setLoaded({ key, data });
    }).catch(() => {
      if (!controller.signal.aborted) setLoaded({ key, failed: true });
    });
    return () => controller.abort();
  }, [id, key]);

  react.useEffect(() => {
    if (!id || current?.data?.category !== "prototype") return;
    const previous = document.title;
    document.title = current.data.title;
    return () => { document.title = previous; };
  }, [id, current]);

  function picture(url, alt, { sizes, ...extra } = {}) {
    return h("img", { ...publicImageProps(mediaUrl(url), sizes), alt, loading: "lazy", decoding: "async", ...extra });
  }

  function badge(project) {
    return h("span", { className: "dev-badge", "data-status": project.status }, statuses[project.status]);
  }

  function coverButton(project) {
    return project.cover && h("button", { type:"button", className:"flora-magnify",
      "data-cover":mediaUrl(project.cover), "aria-label":"放大封面："+project.title, title:"放大封面" });
  }

  function listCard(project) {
    if (project.category === "prototype") return prototypeCard(project);
    return h("article", {key:project.id, className:"dev-card"},
      coverButton(project),
      h(Link, {className:"flora-card-link", to: basePath + "/" + project.id + query },
      h("div", { className: "dev-card-media" }, project.cover ? picture(project.cover, "", { width: 640, height: 360, sizes: gridImageSizes }) :
        h("span", { className: "dev-card-placeholder", "aria-hidden": "true" }, "</>")),
      h("div", { className: "dev-card-body" },
        h("div", { className: "dev-card-meta" }, h("span", null, projectCategoryLabel(project)), badge(project)),
        h("h2", null, project.title),
        h("p", null, project.summary),
        projectTags(project).length > 0 && h("ul", { className: "dev-card-tech" },
          projectTags(project).map(name => h("li", { key: name }, name))),
        h("span", { className: "dev-card-link", "aria-hidden": "true" }, "查看项目 →"))));
  }

  function prototypeCard(project) {
    const game = project.game || {};
    const detailUrl = basePath + "/" + project.id + query;
    const summaryId = "prototype-summary-" + project.id;
    return h("article", { key: project.id, className: "dev-card dev-card--prototype" }, coverButton(project),
      h(Link, { className: "dev-card-media", to: detailUrl, tabIndex: -1, "aria-hidden": "true" },
        project.cover ? picture(project.cover, "", { width: 640, height: 360, sizes: gridImageSizes }) :
          h("span", { className: "dev-card-placeholder", "aria-hidden": "true" }, "</>"),
        game.enabled && h("span", { className: "dev-card-play-tag" }, "PLAYABLE")),
      h("div", { className: "dev-card-body" },
        h("div", { className: "dev-card-meta" }, h("span", null, projectCategoryLabel(project)), badge(project)),
        h("h2", null, h(Link, { to: detailUrl, "aria-describedby": summaryId }, project.title)),
        h("p", { id: summaryId }, project.summary),
        h("div", { className: "dev-card-specs" },
          game.unityVersion && h("span", null, game.unityVersion),
          gameTags(project) && h("span", { className: "dev-card-tags" }, gameTags(project))),
        h("div", { className: "dev-card-actions" },
          playable(project)
            ? h("a", { className: "dev-play-btn", href: playHref(project), "aria-describedby": summaryId }, h("span", { "aria-hidden": "true" }, "▶"), "在线试玩")
            : h("span", { className: "dev-play-btn is-disabled", role: "note" }, game.buildId ? "试玩未启用" : "构建待上传"),
          h(Link, { className: "dev-tech-link", to: detailUrl, "aria-describedby": summaryId }, "查看技术解析"))));
  }

  function filters() {
    return h("div", { ref: filterBar, className: "dev-filters border-b border-guofeng-bark/40" },
      h("div", { className: "container mx-auto flex flex-wrap items-center gap-2 px-6 py-4", role: "group", "aria-label": "项目分类" },
        [["", "全部项目"], ...visibleCategories].map(([value, label], index) =>
          h("button", { key: value, type: "button", "aria-pressed": category === value,
            className: "flora-tap btn-pop flora-filter text-[12.5px]" + (category === value ? " is-active" : ""),
            onClick: () => chooseCategory(value) },
          index > 0 && h("span", { className: "mr-1.5 font-mono text-[10px] tracking-wider opacity-50", "aria-hidden": "true" }, String(index).padStart(2, "0")),
          label))));
  }

  function browseCategories() {
    return h("section", { className: "gdl-cards dev-categories", "aria-label": "浏览游戏开发分类" },
      visibleCategories.map(([value, label], index) => {
        const [english, description, accent] = categoryCards[value];
        return h(Link, {
          key: value, className: "gdl-card", style: { "--card-accent": accent }, to: basePath + "?category=" + value,
          onClick: event => {
            if (event.button === 0 && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey) {
              filterBar.current?.scrollIntoView({ block: "start" });
            }
          },
        },
          h("span", { className: "gdl-card-frame", "aria-hidden": "true" }),
          h("div", { className: "gdl-card-content" },
            h("div", { className: "gdl-card-top", "aria-hidden": "true" },
              h("span", { className: "gdl-card-number" }, String(index + 1).padStart(2, "0")),
              h("span", { className: "gdl-card-label" }, english)),
            h("div", { className: "gdl-card-art", "aria-hidden": "true" },
              picture(categoryArt[value] || "/images/game-development/" + value + ".webp", "", { width: 480, height: 320, sizes: gridImageSizes })),
            h("div", { className: "gdl-card-copy" },
              h("div", { className: "gdl-card-heading" },
                h("h2", null, label), h("span", { className: "gdl-card-link", "aria-hidden": "true" }, "➜")),
              h("p", null, description))));
      }));
  }

  function section(title, children, className = "") {
    return h("section", { className: "dev-section " + className }, h("h2", null, title), children);
  }

  function figure(url, caption) {
    return h("figure", null,
      h("a", { href: mediaUrl(url), target: "_blank", rel: "noopener noreferrer", "aria-label": caption + "，在新窗口查看" },
        picture(url, caption, { width: 1280, height: 720, sizes: gridImageSizes })),
      h("figcaption", null, caption));
  }

  function detail(project) {
    const video = mediaUrl(project.video);
    const prototype = mediaUrl(project.prototype);
    const game = project.game || {};
    const canPlay = playable(project);
    return h("article", { className: "dev-wrap dev-detail" },
      h("header", null,
        h("div", { className: "dev-card-meta" }, h("span", null, projectCategoryLabel(project)), badge(project)),
        h("h1", null, project.title),
        h("p", { className: "dev-summary" }, project.summary),
        project.stack && h("p", { className: "dev-stack" }, "技术栈 · " + project.stack),
        projectTags(project).length > 0 && h("ul", { className: "dev-tech-tags" },
          projectTags(project).map(name => h("li", { key: name }, name))),
        (game.unityVersion || gameTags(project)) && h("p", { className: "dev-stack dev-game-spec" },
          [game.unityVersion, gameTags(project)].filter(Boolean).join(" · ")),
        canPlay && h("div", { className: "dev-detail-playbar" },
          h("a", { className: "dev-play-btn", href: playHref(project) }, h("span", { "aria-hidden": "true" }, "▶"), "在线试玩"),
          h("span", { className: "dev-play-note" }, (game.engine || "Unity WebGL") + " · 桌面浏览器体验最佳")),
        prototype && h("a", { className: "dev-action", href: prototype, target: "_blank", rel: "noopener noreferrer" }, "打开原型 ↗")),
      project.cover && h("div", { className: "dev-cover" }, picture(project.cover, "", { width: 1280, height: 720, loading: "eager" })),
      game.objective && section("游戏目标与玩法", h("p", { className: "dev-prose" }, game.objective)),
      game.controls && section("操作说明", h("p", { className: "dev-prose dev-controls" }, game.controls)),
      game.tech && section("技术实现", h("p", { className: "dev-prose" }, game.tech)),
      Boolean(project.blocks?.length) && section("项目正文",
        h("div", { className: "dev-blocks", dangerouslySetInnerHTML: { __html: renderBlocks(project.blocks) } }), "dev-blocks-section"),
      video && section("开发视频", h(Video, {
        src: video, poster: mediaUrl(project.cover), label: project.title + "开发视频",
      }), "dev-video"),
      Boolean(project.screenshots?.length) && section("工程截图", h("div", { className: "dev-gallery" }, project.screenshots.map(
        (image, index) => h(react.Fragment, { key: index }, figure(image.url, image.caption || "工程截图 " + (index + 1)))))),
      project.architecture && section("技术架构图", figure(project.architecture, project.title + "技术架构图")),
      project.code && section("代码展示", h("div", { className: "dev-code" },
        project.codeLabel && h("p", null, project.codeLabel),
        h("pre", { tabIndex: 0 }, h("code", null, project.code)))),
      project.workflow && section("开发流程", h("p", { className: "dev-prose" }, project.workflow)),
      project.aiUsage && section("AI 工具使用说明", h("p", { className: "dev-prose" }, project.aiUsage)),
      project.retrospective && section("技术复盘", h("p", { className: "dev-prose" }, project.retrospective)),
      Boolean(game.documents?.length) && section("技术文档下载", h("ul", { className: "dev-attachments" }, game.documents.map(
        (file, index) => {
          const url = mediaUrl(file.url);
          if (!url) return null;
          const name = file.name || "技术文档";
          return h("li", { key: index, className: "dev-attachment" },
            h("span", { className: "dev-attachment-name" }, "📄 " + name + (file.size ? " · " + file.size : "")),
            h("div", { className: "dev-attachment-actions" },
              h("a", { href: url, target: "_blank", rel: "noopener noreferrer" }, "预览"),
              h("a", { href: url, download: true }, "下载")));
        }))),
      Boolean(project.links?.length) && section("项目链接", h("ul", { className: "dev-attachments" }, project.links.map(
        (link, index) => h("li", { key: index }, h("a", { href: mediaUrl(link.url), target: "_blank", rel: "noopener noreferrer" }, link.label || link.url))))),
      Boolean(project.attachments?.length) && section("附件", h("ul", { className: "dev-attachments" }, project.attachments.map(
        (file, index) => {
          const url = mediaUrl(file.url);
          if (!url) return null;
          const name = file.name || "附件";
          return h("li", { key: index, className: "dev-attachment" },
            h("span", { className: "dev-attachment-name" }, "📎 " + name + (file.size ? " · " + file.size : "")),
            h("div", { className: "dev-attachment-actions" },
              h("a", { href: url, target: "_blank", rel: "noopener noreferrer", "data-preview-url": url, "data-preview-name": name }, "预览"),
              h("a", { href: url, download: true }, "下载")));
        }))));
  }

  let body;
  if (!current) body = h("p", { className: "dev-message", role: "status" }, "正在加载项目…");
  else if (current.failed) body = h("div", { className: "dev-message", role: "status" },
    h("p", null, "暂时无法加载开发项目。"), h("button", { className: "dev-action", onClick: () => setRequest(request + 1) }, "重试"));
  else if (id) body = current.data ? detail(current.data) : h("div", { className: "dev-message" },
    h("h1", null, "未找到该项目"), h("p", null, "该项目可能尚未发布或已下架。"));
  else {
    const projects = [...localLabs, ...current.data.projects.filter(item => !localLabs.some(lab => lab.id === item.id))]
      .filter(project => !category || categoryGroup(project.category) === category);
    body = projects.length ? h("div", { className: "dev-grid" }, projects.map(listCard)) :
      h("p", { className: "dev-message" }, category ? "这个分类暂无已发布项目。" : "暂无已发布的开发项目。");
  }

  if (id) return h("main", { className: "development-page" },
    h("div", { className: "dev-wrap dev-back" }, h(Link, { to: basePath + query }, "← 返回游戏开发")),
    current?.data ? body : h("div", { className: "dev-wrap" }, body));
  return h("main", { className: "development-page dev-landing game-design-lab" },
    h(Hero, { title: "游戏开发", eyebrow: "GAME DEVELOPMENT",
      description: "从玩法实现到工程优化，记录游戏开发的实践与实验。", stamp: ["GAME", "DEVELOPMENT."] }),
    filters(),
    h("div", { className: "container mx-auto px-6 pb-16 pt-12" },
      !category && browseCategories(),
      h("div", { className: category ? undefined : "dev-catalog-results" }, body)));
}
