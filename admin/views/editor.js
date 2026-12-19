import { api } from "../api.js";
import {
  confirmAction,
  debounce,
  el,
  formatBytes,
  formatDate,
  openModal,
  spinner,
  statusChip,
  toast,
} from "../ui.js";
import { uploadFiles } from "../upload.js";
import {
  attachmentListField,
  dateField,
  field,
  imageListField,
  linkListField,
  mediaField,
  numberField,
  selectField,
  tagChoiceField,
  textField,
  textareaField,
  toggleField,
} from "../fields.js";
import { technicalArtTags, technicalArtTypes } from "../../game-development-taxonomy.js?v=direction1";
import { blocksEditor } from "../blocks.js";
import { blocksToMarkdown, renderAttachmentList, renderBlocks, renderMarkdown } from "/shared/blocks.js";

const STATUS_OPTIONS = [
  { value: "draft", label: "草稿（前台不可见）" },
  { value: "published", label: "已发布" },
  { value: "archived", label: "已下架" },
];

function today() {
  return new Date().toISOString().slice(0, 10);
}

function defaults(kind, category) {
  if (kind === "development") {
    return {
      title: "",
      category: category || "gameplay",
      status: "in-progress",
      summary: "",
      stack: "",
      tools: "",
      tags: [],
      cover: "",
      video: "",
      prototype: "",
      architecture: "",
      screenshots: [],
      links: [],
      attachments: [],
      blocks: [],
      workflow: "",
      aiUsage: "",
      retrospective: "",
      game: {
        enabled: false,
        unityVersion: "",
        tags: "",
        controls: "",
        objective: "",
        tech: "",
        volumeInterface: false,
        documents: [],
      },
    };
  }
  if (kind === "design") {
    return {
      title: "",
      category: category || "concept",
      template: "concept",
      summary: "",
      tags: "",
      publishDate: today(),
      updatedDate: today(),
      readTime: 6,
      cover: "",
      body: "",
      images: [],
      attachments: [],
      blocks: [],
    };
  }
  return {
    title: "",
    subtitle: "",
    category: category || "团队项目",
    project_type: "",
    role: "",
    engine: "",
    theme: "",
    team_type: "",
    duration: "",
    status: "",
    project_date: today(),
    tags: "",
    cover_image: "",
    intro: "",
    responsibilities: "",
    tools: "",
    design_ideas: "",
    dev_process: "",
    challenges: "",
    review: "",
    attribution: "",
    visual_materials: "",
    links: [],
    screenshotSet: [],
    documents: [],
    videos: [],
    sections: "[]",
    designFocus: [],
    publishStatus: "published",
  };
}

function previewDocument(item) {
  const data = item.data || {};
  const cover = data.cover || data.cover_image || "";
  let body = "";
  if (item.kind === "development") {
    body = [
      data.summary ? `<p class="summary">${escapeText(data.summary)}</p>` : "",
      renderBlocks(data.blocks || []),
      data.attachments?.length ? `<h2>附件</h2>${renderAttachmentList(data.attachments)}` : "",
    ].join("");
  } else if (item.kind === "design") {
    body = [
      data.blocks?.length ? renderBlocks(data.blocks) : renderMarkdown(data.body || ""),
      data.attachments?.length ? `<h2>附件</h2>${renderAttachmentList(data.attachments)}` : "",
    ].join("");
  } else {
    body = [
      data.intro ? `<p class="summary">${escapeText(data.intro)}</p>` : "",
      data.responsibilities ? `<h2>职责与成果</h2><p>${escapeText(data.responsibilities)}</p>` : "",
      data.dev_process ? `<h2>开发过程</h2><p>${escapeText(data.dev_process)}</p>` : "",
      data.challenges ? `<h2>难点与挑战</h2><p>${escapeText(data.challenges)}</p>` : "",
      data.review ? `<h2>复盘总结</h2><p>${escapeText(data.review)}</p>` : "",
      data.documents?.length ? `<h2>文档</h2>${renderAttachmentList(data.documents)}` : "",
    ].join("");
  }
  return `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
  <style>
    body{margin:0;padding:28px 24px 60px;background:#fff;color:#161616;font-family:"Noto Sans SC",system-ui,sans-serif;}
    h1{font-size:26px;line-height:1.3;margin:8px 0 14px}
    h2{font-size:17px;margin:26px 0 10px;padding-top:14px;border-top:1px solid #ECECE8}
    .meta{font-size:10.5px;letter-spacing:.14em;color:#8A8A8A;text-transform:uppercase}
    .summary{color:#555;line-height:1.9;font-size:14px}
    .cover{width:100%;margin:14px 0 22px;border:1px solid #E4E4E0}
    img{max-width:100%}.cms-figure{margin:18px 0}.cms-figure img{display:block;border:1px solid #E4E4E0}
    figcaption{font-size:11.5px;color:#888;margin-top:6px}
    .cms-pre{background:#111;color:#eee;padding:14px;overflow:auto;font-size:12px;line-height:1.6}
    .cms-table{width:100%;border-collapse:collapse}.cms-table th,.cms-table td{border:1px solid #E2E2DC;padding:7px 9px;font-size:12.5px;text-align:left}
    .cms-table th{background:#F7F8F3}.cms-divider{border:0;border-top:1px solid #E2E2DC;margin:24px 0}
    .cms-gallery-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}.cms-gallery img{width:100%;aspect-ratio:16/10;object-fit:cover}
    blockquote{margin:14px 0;padding:8px 14px;border-left:3px solid #C8FF00;background:#FAFBF5;color:#555}
    a{color:#3F6212}
    .cms-attachments{list-style:none;margin:12px 0;padding:0}
    .cms-attachment{display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:6px;padding:8px 10px;border:1px solid #E2E2DC}
    .cms-attachment-name{flex:1 1 10rem;min-width:0;overflow-wrap:anywhere;font-size:13px}
    .cms-attachment-size{color:#888;font-size:11.5px}
    .cms-attachment-actions{display:inline-flex;gap:6px;margin-left:auto}
    .cms-attachment-actions a{display:inline-flex;align-items:center;min-height:28px;padding:2px 9px;border:1px solid #DDE6D6;border-radius:4px;background:#fff;font-size:12px;text-decoration:none}
    .empty{color:#999;font-size:13px;padding:40px 0;text-align:center}
  </style></head><body>
  <div class="meta">${escapeText(item.category || "")} · ${item.status === "published" ? "已发布" : "草稿预览"}</div>
  <h1>${escapeText(item.title || "未命名内容")}</h1>
  ${cover ? `<img class="cover" src="${escapeText(cover)}" alt="">` : ""}
  ${body || '<p class="empty">还没有正文内容，添加模块后可在此实时预览。</p>'}
  </body></html>`;
}

function escapeText(value) {
  return String(value ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export async function renderEditor(container, { kind, id, defaultCategory = "", onBack }) {
  container.innerHTML = "";
  container.append(spinner("准备编辑器…"));
  const kindQuery = "?kind=" + encodeURIComponent(kind);

  let taxonomy;
  try {
    taxonomy = (await api.get("/api/admin/taxonomy")).data;
  } catch (error) {
    container.innerHTML = "";
    container.append(el("p", { class: "cms-error" }, error.message));
    return;
  }

  let item;
  const isNew = id === "new";
  if (isNew) {
    item = {
      id: null,
      kind,
      title: "",
      category: defaultCategory,
      status: "draft",
      pinned: false,
      sortOrder: 0,
      slug: "",
      data: defaults(kind, defaultCategory),
    };
  } else {
    try {
      item = (await api.get(`/api/admin/content/${encodeURIComponent(id)}${kindQuery}`)).data;
    } catch (error) {
      container.innerHTML = "";
      container.append(el("p", { class: "cms-error" }, error.message));
      return;
    }
  }
  if (kind === "development") {
    item.data.game = {
      enabled: false,
      unityVersion: "",
      tags: "",
      controls: "",
      objective: "",
      tech: "",
      volumeInterface: false,
      documents: [],
      ...(item.data.game || {}),
    };
  }

  let saveState = "idle";
  let dirty = false;
  let saving = false;
  let applying = false;

  const saveLabel = el("span", { class: "cms-save-state" }, isNew ? "尚未保存" : "已加载");
  const statusSlot = el("span", {});
  const publishBtn = el("button", { class: "cms-btn cms-btn-primary", type: "button" });
  const previewFrame = el("iframe", { class: "cms-preview-frame", title: "实时预览" });

  const schedulePreview = debounce(() => {
    previewFrame.srcdoc = previewDocument({ ...item, data: item.data });
  }, 400);

  const scheduleSave = debounce(() => {
    if (dirty && !saving) save({ silent: true });
  }, 1600);

  function touch() {
    dirty = true;
    saveState = "dirty";
    renderSaveState();
    schedulePreview();
    scheduleSave();
  }

  function renderSaveState() {
    const labels = {
      idle: isNew ? "尚未保存" : "已加载",
      dirty: "有未保存的修改",
      saving: "保存中…",
      saved: "已自动保存",
      failed: "保存失败",
    };
    saveLabel.textContent = labels[saveState] || "";
    saveLabel.dataset.state = saveState;
  }

  function updateStatusSlot() {
    statusSlot.innerHTML = "";
    statusSlot.append(statusChip(item.status));
  }

  async function save({ silent = false, label = "保存草稿" } = {}) {
    if (saving) return false;
    if (kind === "development" && item.category === "technical-art" &&
        (item.status === "published" || label === "发布") && !technicalArtTypes.includes(item.data.projectType)) {
      if (!silent) toast("请先选择 TA 主分类。", "error");
      return false;
    }
    if (!String(item.data.title || "").trim()) {
      if (!silent) toast("请先填写标题。", "error");
      return false;
    }
    saving = true;
    saveState = "saving";
    renderSaveState();
    const payload = {
      kind,
      status: item.status,
      pinned: item.pinned,
      sortOrder: item.sortOrder,
      slug: item.slug,
      data: item.data,
      label,
    };
    try {
      const result = item.id
        ? await api.put(`/api/admin/content/${encodeURIComponent(item.id)}${kindQuery}`, payload)
        : await api.post("/api/admin/content", payload);
      item = result.data;
      dirty = false;
      saveState = "saved";
      if (!silent) toast(label === "发布" ? "已保存" : "草稿已保存", "success");
      if (location.hash.includes("/new")) {
        history.replaceState(null, "", `#/admin/edit/${kind}/${encodeURIComponent(item.id)}`);
      }
      updateStatusSlot();
      return true;
    } catch (error) {
      saveState = "failed";
      toast(error.message, "error");
      return false;
    } finally {
      saving = false;
      renderSaveState();
    }
  }

  async function publish() {
    if (!(await save({ label: "发布" }))) return;
    try {
      const result = await api.post(`/api/admin/content/${encodeURIComponent(item.id)}/publish${kindQuery}`);
      item = result.data;
      updateStatusSlot();
      toast("已发布", "success");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function unpublish() {
    try {
      const result = await api.post(`/api/admin/content/${encodeURIComponent(item.id)}/unpublish${kindQuery}`);
      item = result.data;
      updateStatusSlot();
      toast("已下架", "success");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function openPreview() {
    if (!(await save({ silent: true }))) return;
    try {
      const result = await api.post(`/api/admin/content/${encodeURIComponent(item.id)}/preview${kindQuery}`);
      window.open(result.data.url, "_blank", "noopener");
    } catch (error) {
      toast(error.message, "error");
    }
  }

  async function openRevisions() {
    if (!item.id) {
      toast("保存后可查看历史版本。", "info");
      return;
    }
    let revisions = [];
    try {
      revisions = (await api.get(`/api/admin/content/${encodeURIComponent(item.id)}/revisions${kindQuery}`)).data;
    } catch (error) {
      toast(error.message, "error");
      return;
    }
    const list = el("div", { class: "cms-revisions" });
    if (!revisions.length) list.append(el("p", { class: "cms-muted" }, "还没有历史版本。每次保存会自动生成快照。"));
    for (const revision of revisions) {
      list.append(el("div", { class: "cms-revision" },
        el("div", {},
          el("strong", {}, revision.label || "快照"),
          el("span", { class: "cms-muted" }, " " + formatDate(revision.createdAt))),
        el("div", { class: "cms-row" },
          el("span", { class: "cms-chip cms-chip-" + (revision.status || "draft") }, revision.status === "published" ? "发布态" : "草稿态"),
          el("button", {
            class: "cms-btn cms-btn-ghost cms-btn-xs",
            type: "button",
            onClick: async () => {
              if (!(await confirmAction("恢复该历史版本？当前内容会先保存为新快照。", { confirmLabel: "恢复" }))) return;
              try {
                const restored = await api.post(`/api/admin/content/${encodeURIComponent(item.id)}/revisions/restore${kindQuery}`, { revisionId: revision.id });
                item = restored.data;
                toast("已恢复历史版本", "success");
                render();
              } catch (error) {
                toast(error.message, "error");
              }
            },
          }, "恢复"))));
    }
    openModal({ title: "历史版本", body: list, size: "md", actions: [{ label: "关闭", onClick: close => close() }] });
  }

  async function remove() {
    if (!item.id) {
      onBack();
      return;
    }
    if (!(await confirmAction(`确定删除《${item.data.title}》吗？`, { danger: true, confirmLabel: "删除" }))) return;
    try {
      await api.delete(`/api/admin/content/${encodeURIComponent(item.id)}${kindQuery}`);
      toast("已删除", "success");
      onBack();
    } catch (error) {
      toast(error.message, "error");
    }
  }

  function gameBuildWidget() {
    const picker = el("input", { type: "file", accept: ".zip,application/zip", class: "cms-hidden-input" });
    const info = el("div", { class: "cms-game-build-info" });
    const progress = el("p", { class: "cms-field-hint", role: "status" });
    let busy = false;

    function paint() {
      info.innerHTML = "";
      const game = item.data.game || {};
      if (game.buildId) {
        const uploaded = game.uploadedAt ? new Date(game.uploadedAt).toLocaleString("zh-CN") : "";
        info.append(
          el("div", { class: "cms-game-build-row" },
            el("strong", {}, game.zipName || "Unity WebGL 构建"),
            el("span", { class: "cms-chip cms-chip-published" }, "已上传")),
          el("p", { class: "cms-muted" }, `${game.fileCount || 0} 个文件 · ${formatBytes(game.bytes || 0)}${uploaded ? " · " + uploaded : ""}`),
          el("p", { class: "cms-muted is-mono" }, game.playUrl || `/games/${game.buildId}/${game.entry || "index.html"}`),
          el("div", { class: "cms-row" },
            el("button", { class: "cms-btn cms-btn-ghost cms-btn-sm", type: "button", disabled: busy, onClick: () => picker.click() }, busy ? "处理中…" : "重新上传 ZIP"),
            el("button", {
              class: "cms-btn cms-btn-ghost cms-btn-sm",
              type: "button",
              disabled: busy,
              onClick: () => {
                if (!item.id || item.status !== "published") {
                  toast("请先保存并发布该原型，再打开试玩页。", "info");
                  return;
                }
                window.open("/play.html?id=" + encodeURIComponent(item.id), "_blank", "noopener");
              },
            }, "打开试玩页"),
            el("button", {
              class: "cms-btn cms-btn-ghost cms-btn-sm cms-danger",
              type: "button",
              disabled: busy,
              onClick: async () => {
                if (!(await confirmAction("删除该 WebGL 构建？前台试玩入口会立即失效。", { danger: true, confirmLabel: "删除构建" }))) return;
                try {
                  busy = true;
                  paint();
                  await api.delete(`/api/admin/games/${encodeURIComponent(game.buildId)}`);
                  item.data.game = { ...game, enabled: false, buildId: "", baseUrl: "", playUrl: "", zipName: "", zipSize: 0, fileCount: 0, bytes: 0, uploadedAt: "" };
                  touch();
                  toast("构建已删除", "success");
                } catch (error) {
                  toast(error.message, "error");
                } finally {
                  busy = false;
                  render();
                }
              },
            }, "删除构建")));
      } else {
        info.append(
          el("p", { class: "cms-muted" }, "尚未上传 WebGL 构建。请上传完整的 Unity WebGL ZIP 包，系统会校验目录、安全解压到独立游戏目录，并自动识别 index.html。"),
          el("button", { class: "cms-btn cms-btn-ghost cms-btn-sm", type: "button", disabled: busy, onClick: () => picker.click() }, busy ? "处理中…" : "上传 Unity WebGL ZIP"));
      }
    }

    picker.addEventListener("change", async () => {
      const file = picker.files?.[0];
      picker.value = "";
      if (!file) return;
      if (!/\.zip$/i.test(file.name)) {
        toast("请选择 .zip 压缩包。", "error");
        return;
      }
      busy = true;
      paint();
      try {
        progress.textContent = "正在上传 " + file.name + "…";
        const states = await uploadFiles([file], {
          prefix: "game-zips",
          hidden: true,
          onState: state => { progress.textContent = `正在上传 ${Math.round((state.progress || 0) * 100)}%`; },
        });
        const state = states[0];
        if (state.status !== "done") throw new Error(state.error || "上传失败。");
        progress.textContent = "正在校验压缩包并解压…";
        const result = await api.post("/api/admin/games/import", { assetId: state.asset.id, name: file.name });
        const data = result.data;
        item.data.game = {
          ...(item.data.game || {}),
          enabled: true,
          buildId: data.buildId,
          baseUrl: data.baseUrl,
          playUrl: data.playUrl,
          entry: data.entry,
          zipName: data.zipName,
          zipSize: data.zipSize,
          fileCount: data.fileCount,
          bytes: data.bytes,
          uploadedAt: data.uploadedAt,
        };
        touch();
        toast("WebGL 构建导入成功，开启试玩后保存发布即可上线。", "success");
      } catch (error) {
        toast("导入失败：" + error.message, "error");
      } finally {
        busy = false;
        progress.textContent = "";
        render();
      }
    });

    paint();
    return el("div", { class: "cms-game-build" },
      el("span", { class: "cms-field-label" }, "WebGL 构建包"),
      info,
      el("div", { class: "cms-row" }, picker),
      progress);
  }

  function selectCategoryOptions() {
    if (kind === "development") return taxonomy.developmentCategories;
    if (kind === "design") return taxonomy.designCategories;
    return taxonomy.projectCategories.map(value => ({ value, label: value }));
  }

  function render() {
    container.innerHTML = "";
    updateStatusSlot();
    renderSaveState();

    const back = el("button", {
      class: "cms-back",
      type: "button",
      onClick: async () => {
        if (dirty && !saving) await save({ silent: true });
        onBack();
      },
    }, "← 返回列表");

    const head = el("div", { class: "cms-editor-head" },
      back,
      el("div", { class: "cms-editor-title" },
        el("p", { class: "cms-eyebrow" }, kind === "development" ? "DEVELOPMENT" : kind === "design" ? "GAME DESIGN" : "GAME PROJECT"),
        el("div", { class: "cms-row" }, statusSlot, saveLabel)),
      el("div", { class: "cms-editor-actions" },
        el("button", { class: "cms-btn cms-btn-ghost", type: "button", onClick: () => save({ label: "保存草稿" }) }, "保存"),
        el("button", { class: "cms-btn cms-btn-ghost", type: "button", onClick: openPreview }, "预览"),
        el("button", { class: "cms-btn cms-btn-ghost", type: "button", onClick: openRevisions }, "历史版本"),
        publishBtn,
        el("button", { class: "cms-btn cms-btn-ghost cms-danger", type: "button", onClick: remove }, "删除")));

    publishBtn.textContent = item.status === "published" ? "下架" : "发布";
    publishBtn.onclick = item.status === "published" ? unpublish : publish;

    const main = el("div", { class: "cms-editor-main" });
    const side = el("aside", { class: "cms-editor-side" });

    main.append(
      section("基础信息", [
        textField("标题", item.data.title, value => { item.data.title = value; touch(); }, { hint: "同时用于列表与 SEO 标题" }),
        textField("链接别名 slug", item.slug, value => { item.slug = value; touch(); }, { mono: true, hint: "可选，留空则使用内容 ID" }),
        selectField("分类", item.category, selectCategoryOptions(), value => {
          item.category = value;
          item.data.category = value;
          touch();
          if (kind === "development") render();
        }),
        el("div", { class: "cms-grid-3" },
          selectField("状态", item.status, STATUS_OPTIONS, value => {
            item.status = value;
            item.data.publishStatus = value === "published" ? "published" : "draft";
            updateStatusSlot();
            touch();
          }),
          numberField("排序权重", item.sortOrder, value => { item.sortOrder = value; touch(); }, { hint: "数字越小越靠前" }),
          toggleField("置顶", item.pinned, value => { item.pinned = value; touch(); })),
      ]));

    if (kind === "development") {
      main.append(
        section("项目信息", [
          ...(item.category === "technical-art" ? [
            selectField("TA 主分类（发布必选）", item.data.projectType || "", [
              { value: "", label: "请选择技术方向" },
              ...technicalArtTypes.map(value => ({ value, label: value })),
            ], value => { item.data.projectType = value; touch(); }, { hint: "选择一项，显示在卡片和详情页。其他技术可在作品标签中多选。" }),
          ] : []),
          selectField("开发状态", item.data.status, taxonomy.developmentStatuses, value => { item.data.status = value; touch(); }),
          textareaField("项目简介", item.data.summary, value => { item.data.summary = value; touch(); }, { rows: 3, hint: "列表卡片与详情页摘要，最多 360 字" }),
          textField("技术栈", item.data.stack, value => { item.data.stack = value; touch(); }, { hint: "例如：Unity · C# · Blender" }),
          textField("技术工具", item.data.tools, value => { item.data.tools = value; touch(); }, { hint: "AI 美术工作流页面可填写 GPT / Codex / ComfyUI 等" }),
          tagChoiceField("作品标签", item.data.tags, [...new Set([...technicalArtTags, ...(Array.isArray(item.data.tags) ? item.data.tags : [])])], value => { item.data.tags = value; touch(); }, { hint: "点击选择要显示在作品卡片上的技术标签，可多选" }),
        ]),
        section("封面与媒体", [
          mediaField("封面图", item.data.cover, value => { item.data.cover = value; touch(); }),
          mediaField("开发视频", item.data.video, value => { item.data.video = value; touch(); }, { accept: "video", hint: "超过 200MB 的视频自动走分片上传" }),
          mediaField("技术架构图", item.data.architecture, value => { item.data.architecture = value; touch(); }),
          textField("可玩原型链接", item.data.prototype, value => { item.data.prototype = value; touch(); }, { mono: true }),
          imageListField("工程截图", item.data.screenshots || [], value => { item.data.screenshots = value; touch(); }),
        ]),
        section("Unity WebGL 在线试玩", [
          gameBuildWidget(),
          toggleField("启用在线试玩", item.data.game.enabled, value => { item.data.game.enabled = value; touch(); }, "关闭后项目卡片与详情页不显示试玩入口。"),
          el("div", { class: "cms-grid-3" },
            textField("Unity 版本", item.data.game.unityVersion, value => { item.data.game.unityVersion = value; touch(); }, { hint: "例如：Unity 2022.3 LTS" }),
            textField("技术标签", item.data.game.tags, value => { item.data.game.tags = value; touch(); }, { hint: "以 · 或逗号分隔" }),
            textField("试玩入口", item.data.game.playUrl, value => { item.data.game.playUrl = value; touch(); }, { mono: true, hint: "留空则使用构建目录的 index.html" })),
          toggleField("游戏已实现音量接口", item.data.game.volumeInterface, value => { item.data.game.volumeInterface = value; touch(); }, "需游戏侧实现 FloraBridge.SetVolume 或监听 postMessage。"),
          textareaField("操作说明", item.data.game.controls, value => { item.data.game.controls = value; touch(); }, { rows: 4, hint: "每行一项，例如：WASD 移动 / 鼠标左键 射击" }),
          textareaField("游戏目标与玩法", item.data.game.objective, value => { item.data.game.objective = value; touch(); }, { rows: 4 }),
          textareaField("技术实现说明", item.data.game.tech, value => { item.data.game.tech = value; touch(); }, { rows: 6 }),
          attachmentListField("技术文档", item.data.game.documents || [], value => { item.data.game.documents = value; touch(); }),
        ], "上传完整 ZIP 后自动解压到独立游戏目录；大型构建请使用分片上传。Node 服务会自动配置 WASM/DATA MIME 与 .br/.gz 响应头；GitHub Pages 请使用未压缩构建或开启 Decompression Fallback。"),
        section("正文模块", [blocksEditor(item.data.blocks || [], blocks => { item.data.blocks = blocks; touch(); })],
          "支持标题、段落、Markdown、表格、代码块、图片组、视频、附件与分割线，可拖拽排序。"),
        section("附件与链接", [
          linkListField("项目链接", item.data.links || [], value => { item.data.links = value; touch(); }),
          attachmentListField("附件", item.data.attachments || [], value => { item.data.attachments = value; touch(); }),
        ]),
        section("补充说明（可选）", [
          textareaField("开发流程", item.data.workflow, value => { item.data.workflow = value; touch(); }, { rows: 4 }),
          textareaField("AI 工具使用说明", item.data.aiUsage, value => { item.data.aiUsage = value; touch(); }, { rows: 4 }),
          textareaField("技术复盘", item.data.retrospective, value => { item.data.retrospective = value; touch(); }, { rows: 4 }),
        ]));
    } else if (kind === "design") {
      main.append(
        section("内容信息", [
          selectField("模板", item.data.template || "concept", taxonomy.designTemplates, value => { item.data.template = value; touch(); }),
          textareaField("摘要", item.data.summary, value => { item.data.summary = value; touch(); }, { rows: 3 }),
          textField("标签", item.data.tags, value => { item.data.tags = value; touch(); }, { hint: "以 · 或逗号分隔" }),
          el("div", { class: "cms-grid-3" },
            dateField("发布日期", item.data.publishDate, value => { item.data.publishDate = value; touch(); }),
            dateField("更新日期", item.data.updatedDate, value => { item.data.updatedDate = value; touch(); }),
            numberField("阅读时长（分钟）", item.data.readTime, value => { item.data.readTime = value; touch(); })),
          mediaField("封面图", item.data.cover, value => { item.data.cover = value; touch(); }),
        ]),
        section("正文", [
          blocksEditor(item.data.blocks || [], blocks => { item.data.blocks = blocks; touch(); }),
          el("details", { class: "cms-details" },
            el("summary", {}, "查看自动生成的 Markdown 正文"),
            el("pre", { class: "cms-code-preview" }, item.data.blocks?.length ? blocksToMarkdown(item.data.blocks) : item.data.body || "")),
          textareaField("Markdown 正文（未使用模块时生效）", item.data.body, value => { item.data.body = value; touch(); }, { rows: 8, mono: true }),
        ]),
        section("图片与附件", [
          imageListField("图片", item.data.images || [], value => { item.data.images = value; touch(); }),
          attachmentListField("附件", item.data.attachments || [], value => { item.data.attachments = value; touch(); }),
        ]));
    } else {
      main.append(
        section("作品信息", [
          textField("副标题", item.data.subtitle, value => { item.data.subtitle = value; touch(); }),
          el("div", { class: "cms-grid-3" },
            textField("项目类型", item.data.project_type, value => { item.data.project_type = value; touch(); }),
            textField("担任角色", item.data.role, value => { item.data.role = value; touch(); }),
            textField("引擎", item.data.engine, value => { item.data.engine = value; touch(); })),
          el("div", { class: "cms-grid-3" },
            textField("主题", item.data.theme, value => { item.data.theme = value; touch(); }),
            textField("团队形式", item.data.team_type, value => { item.data.team_type = value; touch(); }),
            textField("周期", item.data.duration, value => { item.data.duration = value; touch(); })),
          el("div", { class: "cms-grid-3" },
            textField("开发状态", item.data.status, value => { item.data.status = value; touch(); }, { hint: "如：已完成 / 开发中" }),
            dateField("项目日期", item.data.project_date, value => { item.data.project_date = value; touch(); }),
            textField("标签", item.data.tags, value => { item.data.tags = value; touch(); })),
          mediaField("封面图", item.data.cover_image, value => { item.data.cover_image = value; touch(); }),
          textareaField("项目简介", item.data.intro, value => { item.data.intro = value; touch(); }, { rows: 3 }),
        ]),
        section("详细内容", [
          textareaField("职责与成果", item.data.responsibilities, value => { item.data.responsibilities = value; touch(); }, { rows: 4 }),
          textareaField("技术工具", item.data.tools, value => { item.data.tools = value; touch(); }, { rows: 2 }),
          textareaField("设计思路", item.data.design_ideas, value => { item.data.design_ideas = value; touch(); }, { rows: 3 }),
          textareaField("开发过程", item.data.dev_process, value => { item.data.dev_process = value; touch(); }, { rows: 4 }),
          textareaField("难点与挑战", item.data.challenges, value => { item.data.challenges = value; touch(); }, { rows: 3 }),
          textareaField("复盘总结", item.data.review, value => { item.data.review = value; touch(); }, { rows: 3 }),
          textareaField("素材说明", item.data.visual_materials, value => { item.data.visual_materials = value; touch(); }, { rows: 2 }),
          textareaField("署名信息", item.data.attribution, value => { item.data.attribution = value; touch(); }, { rows: 2 }),
        ]),
        section("媒体与链接", [
          imageListField("截图", item.data.screenshotSet || [], value => { item.data.screenshotSet = value; touch(); }),
          linkListField("项目链接", item.data.links || [], value => { item.data.links = value; touch(); }),
          attachmentListField("文档", item.data.documents || [], value => { item.data.documents = value; touch(); }),
        ]));
    }

    main.append(advancedSection());

    side.append(
      el("section", { class: "cms-panel cms-side-panel" },
        el("div", { class: "cms-panel-head" }, el("h2", {}, "发布状态"), statusSlot.cloneNode(true)),
        el("p", { class: "cms-muted" }, item.status === "published"
          ? "该内容已通过公开接口开放读取，下架后立即失效。"
          : "草稿不会出现在任何公开接口或前台页面中。"),
        el("div", { class: "cms-side-actions" },
          el("button", { class: "cms-btn cms-btn-primary cms-btn-block", type: "button", onClick: item.status === "published" ? unpublish : publish }, item.status === "published" ? "下架" : "发布"),
          el("button", { class: "cms-btn cms-btn-ghost cms-btn-block", type: "button", onClick: openPreview }, "打开预览页"))),
      el("section", { class: "cms-panel cms-side-panel cms-preview-panel" },
        el("div", { class: "cms-panel-head" }, el("h2", {}, "实时预览"), el("span", { class: "cms-muted" }, "前端样式近似")),
        previewFrame));

    container.append(head, el("div", { class: "cms-editor-grid" }, main, side));
    schedulePreview();
    previewFrame.srcdoc = previewDocument(item);
  }

  function section(title, children, hint) {
    return el("section", { class: "cms-panel cms-form-section" },
      el("div", { class: "cms-panel-head" }, el("h2", {}, title), hint ? el("span", { class: "cms-muted" }, hint) : null),
      el("div", { class: "cms-form-grid" }, children.flat(2)));
  }

  function advancedSection() {
    const textarea = el("textarea", { class: "cms-textarea is-mono", rows: 16 });
    textarea.value = JSON.stringify(item.data, null, 2);
    return el("details", { class: "cms-panel cms-form-section cms-details" },
      el("summary", {}, "高级字段（JSON）· 完整编辑所有原始字段"),
      el("p", { class: "cms-muted" }, "用于编辑表单未覆盖的字段（如 visualGroups、sections）。应用后请检查内容。"),
      textarea,
      el("button", {
        class: "cms-btn cms-btn-ghost cms-btn-sm",
        type: "button",
        onClick: async () => {
          try {
            const parsed = JSON.parse(textarea.value);
            if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("必须是 JSON 对象。");
            const title = parsed.title;
            item.data = parsed;
            if (typeof title === "string" && title.trim()) item.title = title;
            touch();
            toast("已应用 JSON，请保存或等待自动保存", "success");
            render();
          } catch (error) {
            toast("JSON 解析失败：" + error.message, "error");
          }
        },
      }, "应用 JSON"));
  }

  render();
}
