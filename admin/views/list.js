import { api } from "../api.js";
import { confirmAction, el, emptyState, formatDate, spinner, statusChip, toast } from "../ui.js";

function coverOf(item) {
  return item.data?.cover || item.data?.cover_image || "";
}

function createdAt(item) {
  return item.publishedAt || item.updatedAt;
}

export async function renderList(container, options, ctx) {
  const { kind, category = "", title, eyebrow, description, defaultCategory = "" } = options;
  container.innerHTML = "";
  container.append(spinner("读取内容列表…"));

  let items = [];
  let taxonomy = null;
  let keyword = "";
  let statusFilter = "all";
  let dragId = null;

  const query = `/api/admin/content?kind=${encodeURIComponent(kind)}${category ? "&category=" + encodeURIComponent(category) : ""}`;
  const kindQuery = "?kind=" + encodeURIComponent(kind);
  try {
    const result = await api.get(query);
    items = result.data || [];
    taxonomy = result.taxonomy;
  } catch (error) {
    container.innerHTML = "";
    container.append(el("p", { class: "cms-error" }, error.message));
    return;
  }

  container.innerHTML = "";
  const tableBody = el("tbody");
  const counter = el("span", { class: "cms-muted" });

  function categoryLabel(value) {
    if (kind === "development") {
      return taxonomy?.developmentCategories.find(entry => entry.value === value)?.label || value;
    }
    if (kind === "design") {
      return taxonomy?.designCategories.find(entry => entry.value === value)?.label || value;
    }
    return value;
  }

  function filtered() {
    return items.filter(item => {
      if (statusFilter !== "all" && item.status !== statusFilter) return false;
      if (!keyword) return true;
      const text = [item.title, item.data?.summary, item.data?.tags, categoryLabel(item.category)].filter(Boolean).join(" ").toLowerCase();
      return text.includes(keyword.toLowerCase());
    });
  }

  function renderTable() {
    tableBody.innerHTML = "";
    const list = filtered();
    counter.textContent = `${list.length} / ${items.length} 条`;
    if (!list.length) {
      tableBody.append(el("tr", {}, el("td", { colspan: 8 }, emptyState(
        items.length ? "没有匹配的内容" : "这里还没有内容",
        items.length ? "试试调整筛选条件或搜索关键词。" : "点击右上角「新建」开始创作，支持草稿与发布。",
      ))));
      return;
    }
    for (const item of list) {
      const row = el("tr", { draggable: canDrag() ? "true" : "false", "data-id": item.id });
      if (canDrag()) {
        row.addEventListener("dragstart", event => {
          dragId = item.id;
          row.classList.add("is-dragging");
          event.dataTransfer.effectAllowed = "move";
          event.dataTransfer.setData("text/plain", item.id);
        });
        row.addEventListener("dragend", () => {
          dragId = null;
          row.classList.remove("is-dragging");
          tableBody.querySelectorAll(".is-drop-target").forEach(node => node.classList.remove("is-drop-target"));
        });
        row.addEventListener("dragover", event => {
          event.preventDefault();
          row.classList.add("is-drop-target");
        });
        row.addEventListener("dragleave", () => row.classList.remove("is-drop-target"));
        row.addEventListener("drop", async event => {
          event.preventDefault();
          row.classList.remove("is-drop-target");
          if (!dragId || dragId === item.id) return;
          const ordered = [...items];
          const from = ordered.findIndex(entry => entry.id === dragId);
          const to = ordered.findIndex(entry => entry.id === item.id);
          if (from < 0 || to < 0) return;
          const [moved] = ordered.splice(from, 1);
          ordered.splice(to, 0, moved);
          items = ordered;
          renderTable();
          try {
            await api.post("/api/admin/content/reorder", { kind, ids: ordered.map(entry => entry.id) });
            toast("排序已保存", "success");
          } catch (error) {
            toast(error.message, "error");
          }
        });
      }

      const editHash = `#/admin/edit/${item.kind}/${encodeURIComponent(item.id)}`;
      const cover = coverOf(item);
      const actions = el("div", { class: "cms-row-actions" },
        el("a", { class: "cms-btn cms-btn-ghost cms-btn-xs", href: editHash }, "编辑"),
        el("button", {
          class: "cms-btn cms-btn-ghost cms-btn-xs",
          type: "button",
          onClick: async () => {
            try {
              const result = await api.post(`/api/admin/content/${encodeURIComponent(item.id)}/preview${kindQuery}`);
              window.open(result.data.url, "_blank", "noopener");
            } catch (error) {
              toast(error.message, "error");
            }
          },
        }, "预览"),
        el("button", {
          class: "cms-btn cms-btn-ghost cms-btn-xs",
          type: "button",
          onClick: async () => {
            const action = item.status === "published" ? "unpublish" : "publish";
            try {
              await api.post(`/api/admin/content/${encodeURIComponent(item.id)}/${action}${kindQuery}`);
              toast(action === "publish" ? "已发布，前台即刻生效" : "已下架，前台不再展示", "success");
              await reload();
            } catch (error) {
              toast(error.message, "error");
            }
          },
        }, item.status === "published" ? "下架" : "发布"),
        el("button", {
          class: "cms-btn cms-btn-ghost cms-btn-xs",
          type: "button",
          title: item.pinned ? "取消置顶" : "置顶",
          onClick: async () => {
            try {
              await api.post(`/api/admin/content/${encodeURIComponent(item.id)}/pin${kindQuery}`, { pinned: !item.pinned });
              await reload();
            } catch (error) {
              toast(error.message, "error");
            }
          },
        }, item.pinned ? "取消置顶" : "置顶"),
        el("button", {
          class: "cms-btn cms-btn-ghost cms-btn-xs cms-danger",
          type: "button",
          onClick: async () => {
            if (!(await confirmAction(`确定删除《${item.title}》吗？删除后不可恢复（历史版本仍保留在备份中）。`, { danger: true, confirmLabel: "删除" }))) return;
            try {
              await api.delete(`/api/admin/content/${encodeURIComponent(item.id)}${kindQuery}`);
              toast("已删除", "success");
              await reload();
            } catch (error) {
              toast(error.message, "error");
            }
          },
        }, "删除"));

      row.append(
        el("td", { class: "cms-cell-drag" }, canDrag() ? "⠿" : ""),
        el("td", { class: "cms-cell-cover" }, cover
          ? el("img", { src: cover, alt: "", loading: "lazy" })
          : el("span", { class: "cms-cover-placeholder" }, "—")),
        el("td", {},
          el("a", { class: "cms-row-title", href: editHash }, item.title),
          el("span", { class: "cms-row-summary" }, item.data?.summary || item.data?.subtitle || item.data?.intro || "")),
        el("td", {}, el("span", { class: "cms-chip cms-chip-plain" }, categoryLabel(item.category))),
        el("td", {}, statusChip(item.status)),
        el("td", {}, item.pinned ? el("span", { class: "cms-pin is-on" }, "★ 置顶") : el("span", { class: "cms-pin" }, "—")),
        el("td", { class: "cms-cell-time" }, formatDate(createdAt(item))),
        el("td", {}, actions));
      tableBody.append(row);
    }
  }

  function canDrag() {
    return statusFilter === "all" && !keyword && !category;
  }

  async function reload() {
    try {
      const result = await api.get(query);
      items = result.data || [];
      renderTable();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  const search = el("input", {
    class: "cms-input cms-search",
    placeholder: "搜索标题、标签…",
    onInput: event => {
      keyword = event.target.value;
      renderTable();
    },
  });

  const statusSelect = el("select", {
    class: "cms-select",
    onChange: event => {
      statusFilter = event.target.value;
      renderTable();
    },
  },
    el("option", { value: "all" }, "全部状态"),
    el("option", { value: "published" }, "已发布"),
    el("option", { value: "draft" }, "草稿"),
    el("option", { value: "archived" }, "已下架"));

  const newHref = `#/admin/edit/${kind}/new${defaultCategory || category ? "?category=" + encodeURIComponent(defaultCategory || category) : ""}`;

  container.append(
    el("div", { class: "cms-page-head" },
      el("div", {},
        el("p", { class: "cms-eyebrow" }, eyebrow || kind.toUpperCase()),
        el("h1", {}, title),
        el("p", { class: "cms-muted" }, description)),
      el("a", { class: "cms-btn cms-btn-primary", href: newHref }, "+ 新建")),
    el("div", { class: "cms-toolbar" },
      search,
      statusSelect,
      el("button", { class: "cms-btn cms-btn-ghost cms-btn-sm", type: "button", onClick: reload }, "刷新"),
      counter),
    el("div", { class: "cms-table-wrap" },
      el("table", { class: "cms-table" },
        el("thead", {},
          el("tr", {},
            el("th", { class: "cms-cell-drag" }, ""),
            el("th", {}, "封面"),
            el("th", {}, "标题 / 摘要"),
            el("th", {}, "分类"),
            el("th", {}, "状态"),
            el("th", {}, "置顶"),
            el("th", {}, "更新时间"),
            el("th", {}, "操作"))),
        tableBody)));

  renderTable();
  return { reload };
}
