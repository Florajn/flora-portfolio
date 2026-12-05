import { api } from "../api.js";
import { confirmAction, el, emptyState, formatBytes, formatDate, openModal, spinner, toast } from "../ui.js";
import { uploadFiles } from "../upload.js";

export async function renderMedia(container, ctx) {
  container.innerHTML = "";
  container.append(spinner("读取素材库…"));
  let assets = [];
  let config = { mode: "local", threshold: 200 * 1024 * 1024 };
  let keyword = "";

  async function load() {
    const result = await api.get("/api/admin/media");
    assets = result.data || [];
    config = result.config || config;
  }

  try {
    await load();
  } catch (error) {
    container.innerHTML = "";
    container.append(el("p", { class: "cms-error" }, error.message));
    return;
  }

  container.innerHTML = "";
  const grid = el("div", { class: "cms-media-grid" });
  const uploadLog = el("div", { class: "cms-upload-log" });
  const counter = el("span", { class: "cms-muted" });

  function isImage(asset) {
    return /^image\//.test(asset.mime || "") || /\.(png|jpe?g|webp|gif|avif|svg)(\?|#|$)/i.test(asset.url);
  }

  function renderGrid() {
    grid.innerHTML = "";
    const list = assets.filter(asset => !keyword || asset.name.toLowerCase().includes(keyword.toLowerCase()));
    counter.textContent = `${list.length} / ${assets.length} 个文件`;
    if (!list.length) {
      grid.append(emptyState("素材库为空", "拖拽或点击上方按钮上传图片、视频与附件。"));
      return;
    }
    for (const asset of list) {
      const card = el("article", { class: "cms-media-card" },
        el("div", { class: "cms-media-thumb" },
          isImage(asset)
            ? el("img", { src: asset.thumbUrl || asset.url, alt: asset.name, loading: "lazy" })
            : el("span", { class: "cms-media-file" }, /^video\//.test(asset.mime) || /\.(mp4|webm|mov)/i.test(asset.url) ? "▶" : "▣")),
        el("div", { class: "cms-media-meta" },
          el("strong", { title: asset.name }, asset.name),
          el("span", { class: "cms-muted" }, `${formatBytes(asset.size)} · ${formatDate(asset.createdAt, false)}`)),
        el("div", { class: "cms-media-actions" },
          el("button", {
            class: "cms-btn cms-btn-ghost cms-btn-xs",
            type: "button",
            onClick: async () => {
              try {
                await navigator.clipboard.writeText(location.origin + asset.url);
                toast("链接已复制", "success");
              } catch {
                toast(asset.url, "info", 6000);
              }
            },
          }, "复制链接"),
          el("button", {
            class: "cms-btn cms-btn-ghost cms-btn-xs",
            type: "button",
            onClick: () => {
              const input = el("input", { class: "cms-input", value: asset.name });
              openModal({
                title: "重命名素材",
                size: "sm",
                body: input,
                actions: [
                  { label: "取消", onClick: close => close() },
                  {
                    label: "保存",
                    variant: "primary",
                    onClick: async close => {
                      try {
                        const result = await api.patch(`/api/admin/media/${asset.id}`, { name: input.value });
                        Object.assign(asset, result.data);
                        renderGrid();
                        toast("已重命名", "success");
                        close();
                      } catch (error) {
                        toast(error.message, "error");
                      }
                    },
                  },
                ],
              });
            },
          }, "重命名"),
          asset.managed === false
            ? el("span", { class: "cms-chip cms-chip-plain" }, "原始素材")
            : el("button", {
                class: "cms-btn cms-btn-ghost cms-btn-xs cms-danger",
                type: "button",
                onClick: async () => {
                  if (!(await confirmAction(`删除素材《${asset.name}》？引用该文件的页面将出现裂图。`, { danger: true, confirmLabel: "删除" }))) return;
                  try {
                    await api.delete(`/api/admin/media/${asset.id}`);
                    assets = assets.filter(entry => entry.id !== asset.id);
                    renderGrid();
                    toast("已删除", "success");
                  } catch (error) {
                    toast(error.message, "error");
                  }
                },
              }, "删除")));
      grid.append(card);
    }
  }

  function upload(files) {
    if (!files.length) return;
    const list = [...files];
    uploadLog.innerHTML = "";
    uploadLog.classList.add("is-active");
    const rows = list.map(file => {
      const bar = el("span", { class: "cms-bar-fill", style: { width: "0%" } });
      const label = el("span", { class: "cms-muted" }, "等待中…");
      const retry = el("button", { class: "cms-btn cms-btn-ghost cms-btn-xs", type: "button" }, "重试");
      const row = el("div", { class: "cms-upload-row" },
        el("div", { class: "cms-upload-info" },
          el("strong", {}, file.name),
          el("span", { class: "cms-muted" }, formatBytes(file.size) + (file.size > config.threshold ? " · 分片上传" : ""))),
        el("div", { class: "cms-bar" }, bar),
        label,
        retry);
      uploadLog.append(row);
      return { file, row, bar, label, retry };
    });

    uploadFiles(list, {
      onState: state => {
        const target = rows.find(entry => entry.file === state.file);
        if (!target) return;
        target.bar.style.width = Math.round(state.progress * 100) + "%";
        target.label.textContent = state.status === "retrying" ? "重试中…" : state.status === "failed" ? state.error : Math.round(state.progress * 100) + "%";
        target.label.classList.toggle("cms-error", state.status === "failed");
        target.retry.style.display = state.status === "failed" ? "" : "none";
        target.retry.onclick = () => upload([state.file]);
      },
    }).then(async states => {
      const failed = states.filter(state => state.status === "failed").length;
      toast(failed ? `上传结束，失败 ${failed} 个` : "全部上传完成", failed ? "error" : "success");
      await load();
      renderGrid();
      setTimeout(() => uploadLog.classList.remove("is-active"), 4000);
    });
  }

  const fileInput = el("input", {
    type: "file",
    multiple: true,
    class: "cms-hidden-input",
    onChange: event => upload([...(event.target.files || [])]),
  });

  const dropZone = el("div", {
    class: "cms-dropzone",
    onDragover: event => {
      event.preventDefault();
      dropZone.classList.add("is-over");
    },
    onDragleave: () => dropZone.classList.remove("is-over"),
    onDrop: event => {
      event.preventDefault();
      dropZone.classList.remove("is-over");
      upload([...(event.dataTransfer?.files || [])]);
    },
  },
    el("strong", {}, "拖拽文件到这里上传"),
    el("span", { class: "cms-muted" }, `图片自动生成缩略图；超过 ${Math.round(config.threshold / 1024 / 1024)}MB 的视频使用分片上传`),
    el("button", { class: "cms-btn cms-btn-ghost cms-btn-sm", type: "button", onClick: () => fileInput.click() }, "选择文件"),
    fileInput);

  container.append(
    el("div", { class: "cms-page-head" },
      el("div", {},
        el("p", { class: "cms-eyebrow" }, "ASSETS"),
        el("h1", {}, "素材管理"),
        el("p", { class: "cms-muted" }, `存储：${config.mode === "r2" ? "Cloudflare R2 对象存储" : "本地 uploads/cms（开发模式）"} · 分片阈值 ${Math.round(config.threshold / 1024 / 1024)}MB`)),
      el("span", { class: "cms-chip cms-chip-live" }, config.mode === "r2" ? "R2 已启用" : "本地存储")),
    dropZone,
    uploadLog,
    el("div", { class: "cms-toolbar" },
      el("input", {
        class: "cms-input cms-search",
        placeholder: "搜索素材名称…",
        onInput: event => {
          keyword = event.target.value;
          renderGrid();
        },
      }),
      el("button", { class: "cms-btn cms-btn-ghost cms-btn-sm", type: "button", onClick: async () => { await load(); renderGrid(); } }, "刷新"),
      counter),
    grid);

  renderGrid();
}
