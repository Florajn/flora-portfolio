import { api } from "../api.js";
import { el, formatBytes, formatDate, kindLabel, spinner, statusChip, toast } from "../ui.js";

const LINKS = [
  { hash: "#/admin/edit/development/new?category=art-workflow", label: "新建 AI 美术工作流页面", note: "游戏开发 · art-workflow" },
  { hash: "#/admin/edit/development/new?category=technical-art", label: "新建 TA 技术美术作品", note: "游戏开发 · technical-art" },
  { hash: "#/admin/games", label: "管理游戏作品", note: "作品排序、封面与发布状态" },
  { hash: "#/admin/media", label: "上传素材", note: "图片 / 视频 / 附件" },
  { hash: "#/admin/resume", label: "维护在线简历", note: "简历数据与附件" },
];

export async function renderDashboard(container, ctx) {
  container.innerHTML = "";
  container.append(spinner("读取管理概览…"));
  let data;
  try {
    data = (await api.get("/api/admin/overview")).data;
  } catch (error) {
    container.innerHTML = "";
    container.append(el("p", { class: "cms-error" }, error.message));
    return;
  }
  container.innerHTML = "";

  const cards = [
    { label: "游戏作品", value: data.counts.project || 0, kind: "project", hash: "#/admin/games" },
    { label: "游戏策划", value: data.counts.design || 0, kind: "design", hash: "#/admin/design" },
    { label: "游戏开发", value: data.counts.development || 0, kind: "development", hash: "#/admin/development" },
    { label: "素材文件", value: data.media.count, extra: formatBytes(data.media.bytes), hash: "#/admin/media" },
  ];

  container.append(
    el("div", { class: "cms-page-head" },
      el("div", {},
        el("p", { class: "cms-eyebrow" }, "OVERVIEW"),
        el("h1", {}, "管理概览"),
        el("p", { class: "cms-muted" }, ctx.pagesSync ? "发布与下架会自动同步到正式站，可在顶部查看提交状态。" : "发布后，已连接内容库的前台会显示最新内容。")),
      el("div", { class: "cms-mode" },
        el("span", { class: "cms-chip cms-chip-live" }, "数据 · " + data.mode),
        el("span", { class: "cms-chip" }, "素材 · " + (ctx.storage || "local")))),

    el("div", { class: "cms-stat-grid" },
      cards.map(card => el("a", { class: "cms-stat", href: card.hash },
        el("span", { class: "cms-stat-label" }, card.label),
        el("strong", { class: "cms-stat-value" }, String(card.value)),
        card.extra ? el("span", { class: "cms-stat-extra" }, card.extra) : el("span", { class: "cms-stat-extra" }, "查看列表")))),

    el("div", { class: "cms-dashboard-grid" },
      el("section", { class: "cms-panel" },
        el("div", { class: "cms-panel-head" }, el("h2", {}, "内容状态"), el("span", { class: "cms-muted" }, "全部分类")),
        el("div", { class: "cms-status-bars" },
          ["published", "draft", "archived"].map(status => {
            const count = data.statuses[status] || 0;
            const total = Math.max(1, Object.values(data.statuses).reduce((sum, value) => sum + value, 0));
            return el("div", { class: "cms-status-bar" },
              el("div", { class: "cms-status-bar-head" }, statusChip(status), el("span", {}, String(count))),
              el("div", { class: "cms-bar" }, el("span", { class: "cms-bar-fill is-" + status, style: { width: Math.round((count / total) * 100) + "%" } })));
          }))),
      el("section", { class: "cms-panel" },
        el("div", { class: "cms-panel-head" }, el("h2", {}, "快捷操作"), el("span", { class: "cms-muted" }, "常用入口")),
        el("div", { class: "cms-quick-links" },
          LINKS.map(link => el("a", { class: "cms-quick-link", href: link.hash },
            el("span", {}, link.label),
            el("small", {}, link.note))))) ),

    el("section", { class: "cms-panel" },
      el("div", { class: "cms-panel-head" }, el("h2", {}, "最近更新"), el("span", { class: "cms-muted" }, "按修改时间")),
      data.recent.length
        ? el("div", { class: "cms-recent" }, data.recent.map(item => {
            const path = `#/admin/edit/${item.kind}/${encodeURIComponent(item.id)}`;
            return el("a", { class: "cms-recent-row", href: path },
              el("span", { class: "cms-recent-kind" }, kindLabel(item.kind)),
              el("span", { class: "cms-recent-title" }, item.title),
              statusChip(item.status),
              el("span", { class: "cms-recent-time" }, formatDate(item.updatedAt)));
          }))
        : el("p", { class: "cms-muted" }, "暂无内容。"))
  );
}
