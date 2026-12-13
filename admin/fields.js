import { api } from "./api.js";
import { el, openModal, toast, formatBytes } from "./ui.js";
import { uploadFiles } from "./upload.js";
import { previewAttachment } from "/shared/attachment-preview.js";

export function field(label, control, hint) {
  return el("label", { class: "cms-field" },
    el("span", { class: "cms-field-label" }, label),
    control,
    hint ? el("span", { class: "cms-field-hint" }, hint) : null);
}

export function textField(label, value, onChange, { placeholder = "", mono = false, hint = "", type = "text" } = {}) {
  const input = el("input", {
    class: "cms-input" + (mono ? " is-mono" : ""),
    type,
    value: value ?? "",
    placeholder,
    onInput: event => onChange(event.target.value),
  });
  return field(label, input, hint);
}

export function textareaField(label, value, onChange, { rows = 4, mono = false, placeholder = "", hint = "" } = {}) {
  const area = el("textarea", {
    class: "cms-textarea" + (mono ? " is-mono" : ""),
    rows,
    placeholder,
    onInput: event => onChange(event.target.value),
  });
  area.value = value ?? "";
  return field(label, area, hint);
}

export function tagChoiceField(label, value, options, onChange, { hint = "" } = {}) {
  const selected = new Set((Array.isArray(value) ? value : String(value || "").split(/[·,，、;；\n]/)).map(name => String(name).trim()).filter(Boolean));
  const group = el("div", { class: "cms-tag-picker" });
  for (const name of options) {
    const chip = el("button", {
      type: "button",
      class: "cms-tag-choice" + (selected.has(name) ? " is-active" : ""),
      "aria-pressed": selected.has(name) ? "true" : "false",
      onClick: () => {
        if (selected.has(name)) selected.delete(name);
        else selected.add(name);
        chip.classList.toggle("is-active", selected.has(name));
        chip.setAttribute("aria-pressed", selected.has(name) ? "true" : "false");
        onChange(options.filter(option => selected.has(option)));
      },
    }, name);
    group.append(chip);
  }
  return field(label, group, hint);
}

export function selectField(label, value, options, onChange, { hint = "" } = {}) {
  const select = el("select", { class: "cms-select", onChange: event => onChange(event.target.value) });
  for (const option of options) {
    select.append(el("option", { value: option.value, selected: String(option.value) === String(value) }, option.label));
  }
  return field(label, select, hint);
}

export function numberField(label, value, onChange, { min = 0, max = 999999, step = 1, hint = "" } = {}) {
  return field(label, el("input", {
    class: "cms-input",
    type: "number",
    min,
    max,
    step,
    value: value ?? 0,
    onInput: event => onChange(Number(event.target.value || 0)),
  }), hint);
}

export function dateField(label, value, onChange, { hint = "" } = {}) {
  return field(label, el("input", {
    class: "cms-input",
    type: "date",
    value: value || "",
    onInput: event => onChange(event.target.value),
  }), hint);
}

export function toggleField(label, checked, onChange, hint = "") {
  const input = el("input", { type: "checkbox", checked: Boolean(checked), onChange: event => onChange(event.target.checked) });
  return el("label", { class: "cms-switch-field" },
    input,
    el("span", { class: "cms-switch" }),
    el("span", { class: "cms-switch-label" }, label),
    hint ? el("span", { class: "cms-field-hint" }, hint) : null);
}

export function mediaField(label, value, onChange, { accept = "image", hint = "" } = {}) {
  const preview = el("div", { class: "cms-media-preview" });
  const render = current => {
    preview.innerHTML = "";
    if (current) {
      const isVideo = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(current);
      preview.append(isVideo
        ? el("video", { src: current, muted: true, preload: "metadata" })
        : el("img", { src: current, alt: "", loading: "lazy" }));
      preview.append(el("button", {
        class: "cms-icon-btn cms-media-clear",
        type: "button",
        title: "清除",
        onClick: () => {
          onChange("");
          render("");
        },
      }, "✕"));
    } else {
      preview.append(el("span", { class: "cms-media-empty" }, accept === "video" ? "未选择视频" : "未选择图片"));
    }
  };
  render(value);
  const input = el("input", {
    class: "cms-input is-mono",
    value: value || "",
    placeholder: "/uploads/... 或 https://...",
    onInput: event => {
      onChange(event.target.value);
      render(event.target.value);
    },
  });
  const choose = el("button", {
    class: "cms-btn cms-btn-ghost cms-btn-sm",
    type: "button",
    onClick: async () => {
      const asset = await pickMedia({ accept });
      if (asset) {
        onChange(asset.url);
        input.value = asset.url;
        render(asset.url);
      }
    },
  }, "从素材库选择");
  const upload = el("button", {
    class: "cms-btn cms-btn-ghost cms-btn-sm",
    type: "button",
    onClick: () => {
      const picker = el("input", { type: "file", accept: accept === "video" ? "video/*" : accept === "file" ? "*/*" : "image/*" });
      picker.addEventListener("change", async () => {
        const file = picker.files?.[0];
        if (!file) return;
        toast("正在上传 " + file.name + "…");
        const [state] = await uploadFiles([file]);
        if (state.status === "done") {
          onChange(state.asset.url);
          input.value = state.asset.url;
          render(state.asset.url);
          toast("上传完成", "success");
        } else {
          toast("上传失败：" + state.error, "error");
        }
      });
      picker.click();
    },
  }, "上传新文件");
  return field(label, el("div", { class: "cms-media-field" }, preview, input, el("div", { class: "cms-row" }, choose, upload)), hint);
}

export async function pickMedia({ accept = "image", multiple = false } = {}) {
  return new Promise(resolve => {
    let selected = new Set();
    let items = [];
    let keyword = "";
    const grid = el("div", { class: "cms-picker-grid" });
    const search = el("input", { class: "cms-input", placeholder: "搜索素材名称…", onInput: event => { keyword = event.target.value; renderGrid(); } });
    const isImage = asset => /\.(png|jpe?g|webp|gif|avif|svg)(\?|#|$)/i.test(asset.url) || /^image\//.test(asset.mime || "");
    const isVideo = asset => /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(asset.url) || /^video\//.test(asset.mime || "");

    function renderGrid() {
      grid.innerHTML = "";
      const list = items.filter(asset => {
        if (accept === "image" && !isImage(asset)) return false;
        if (accept === "video" && !isVideo(asset)) return false;
        return !keyword || asset.name.toLowerCase().includes(keyword.toLowerCase());
      });
      if (!list.length) {
        grid.append(el("p", { class: "cms-muted" }, "素材库为空，请先上传。"));
        return;
      }
      for (const asset of list) {
        const card = el("button", {
          class: "cms-picker-item" + (selected.has(asset.id) ? " is-selected" : ""),
          type: "button",
          onClick: () => {
            if (multiple) {
              if (selected.has(asset.id)) selected.delete(asset.id);
              else selected.add(asset.id);
              card.classList.toggle("is-selected");
            } else {
              selected = new Set([asset.id]);
              grid.querySelectorAll(".cms-picker-item").forEach(node => node.classList.remove("is-selected"));
              card.classList.add("is-selected");
            }
          },
        },
          el("span", { class: "cms-picker-thumb" },
            isImage(asset)
              ? el("img", { src: asset.thumbUrl || asset.url, alt: "", loading: "lazy" })
              : el("span", { class: "cms-picker-icon" }, isVideo(asset) ? "▶" : "▣")),
          el("span", { class: "cms-picker-name" }, asset.name),
          el("span", { class: "cms-picker-meta" }, formatBytes(asset.size)));
        grid.append(card);
      }
    }

    async function load() {
      try {
        const result = await api.get("/api/admin/media");
        items = result.data || [];
        renderGrid();
      } catch (error) {
        toast(error.message, "error");
      }
    }

    const modal = openModal({
      title: "选择素材",
      size: "lg",
      body: el("div", { class: "cms-picker" },
        el("div", { class: "cms-picker-bar" },
          search,
          el("label", { class: "cms-btn cms-btn-ghost cms-btn-sm" },
            "批量上传",
            el("input", {
              type: "file",
              multiple: true,
              accept: accept === "video" ? "video/*" : accept === "image" ? "image/*" : "*/*",
              class: "cms-hidden-input",
              onChange: async event => {
                const files = [...(event.target.files || [])];
                if (!files.length) return;
                const states = await uploadFiles(files);
                const failed = states.filter(state => state.status === "failed");
                toast(`上传完成，成功 ${states.length - failed.length} 个`, failed.length ? "error" : "success");
                await load();
              },
            })),
          el("button", { class: "cms-btn cms-btn-ghost cms-btn-sm", type: "button", onClick: load }, "刷新")),
        grid),
      actions: [
        { label: "取消", onClick: close => { close(); resolve(multiple ? [] : null); } },
        {
          label: "确定",
          variant: "primary",
          onClick: close => {
            const chosen = items.filter(asset => selected.has(asset.id));
            close();
            resolve(multiple ? chosen : chosen[0] || null);
          },
        },
      ],
    });
    modal.root.addEventListener("cms:closed", () => resolve(multiple ? [] : null), { once: true });
    load();
  });
}

export function imageListField(label, items, onChange, { caption = true, hint = "" } = {}) {
  const list = el("div", { class: "cms-list-editor" });
  const value = () => (Array.isArray(items) ? items : []);

  function render() {
    list.innerHTML = "";
    value().forEach((item, index) => {
      const row = el("div", { class: "cms-list-row" },
        el("span", { class: "cms-drag-handle" }, "⠿"),
        el("img", { class: "cms-list-thumb", src: item.url, alt: "", loading: "lazy" }),
        el("div", { class: "cms-list-fields" },
          el("input", {
            class: "cms-input is-mono",
            value: item.url || "",
            placeholder: "图片地址",
            onInput: event => { items[index].url = event.target.value; },
          }),
          caption
            ? el("input", {
                class: "cms-input",
                value: item.caption || "",
                placeholder: "图片说明（可选）",
                onInput: event => { items[index].caption = event.target.value; },
              })
            : null),
        el("div", { class: "cms-list-actions" },
          el("button", { class: "cms-icon-btn", type: "button", title: "上移", onClick: () => move(index, -1) }, "↑"),
          el("button", { class: "cms-icon-btn", type: "button", title: "下移", onClick: () => move(index, 1) }, "↓"),
          el("button", {
            class: "cms-icon-btn",
            type: "button",
            title: "删除",
            onClick: () => { items.splice(index, 1); onChange([...items]); render(); },
          }, "✕")));
      list.append(row);
    });
    list.append(el("div", { class: "cms-row" },
      el("button", {
        class: "cms-btn cms-btn-ghost cms-btn-sm",
        type: "button",
        onClick: async () => {
          const assets = await pickMedia({ accept: "image", multiple: true });
          for (const asset of assets) items.push({ url: asset.url, caption: "" });
          onChange([...items]);
          render();
        },
      }, "+ 从素材库添加"),
      el("button", {
        class: "cms-btn cms-btn-ghost cms-btn-sm",
        type: "button",
        onClick: () => {
          const picker = el("input", { type: "file", accept: "image/*", multiple: true });
          picker.addEventListener("change", async () => {
            const files = [...(picker.files || [])];
            if (!files.length) return;
            const states = await uploadFiles(files);
            for (const state of states) if (state.status === "done") items.push({ url: state.asset.url, caption: "" });
            onChange([...items]);
            render();
          });
          picker.click();
        },
      }, "上传图片")));
  }

  function move(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= items.length) return;
    [items[index], items[target]] = [items[target], items[index]];
    onChange([...items]);
    render();
  }

  render();
  return field(label, list, hint);
}

export function linkListField(label, items, onChange, { hint = "" } = {}) {
  const list = el("div", { class: "cms-list-editor" });
  function render() {
    list.innerHTML = "";
    (items || []).forEach((item, index) => {
      list.append(el("div", { class: "cms-list-row" },
        el("div", { class: "cms-list-fields cms-list-fields-row" },
          el("input", { class: "cms-input", value: item.label || "", placeholder: "链接名称", onInput: event => { item.label = event.target.value; } }),
          el("input", { class: "cms-input is-mono", value: item.url || "", placeholder: "https://…", onInput: event => { item.url = event.target.value; } })),
        el("button", {
          class: "cms-icon-btn",
          type: "button",
          title: "删除",
          onClick: () => { items.splice(index, 1); onChange([...items]); render(); },
        }, "✕")));
    });
    list.append(el("button", {
      class: "cms-btn cms-btn-ghost cms-btn-sm",
      type: "button",
      onClick: () => { items.push({ label: "", url: "" }); onChange([...items]); render(); },
    }, "+ 添加链接"));
  }
  render();
  return field(label, list, hint);
}

export function attachmentListField(label, items, onChange, { hint = "" } = {}) {
  const list = el("div", { class: "cms-list-editor" });
  function render() {
    list.innerHTML = "";
    (items || []).forEach((item, index) => {
      const href = item.url ? item.url.trim() : "";
      list.append(el("div", { class: "cms-list-row" },
        el("div", { class: "cms-list-fields cms-list-fields-row" },
          el("input", { class: "cms-input", value: item.name || "", placeholder: "附件名称", onInput: event => { item.name = event.target.value; } }),
          el("input", { class: "cms-input is-mono", value: item.url || "", placeholder: "/uploads/…", onInput: event => { item.url = event.target.value; } })),
        el("div", { class: "cms-list-actions" },
          el("button", {
            class: "cms-btn cms-btn-ghost cms-btn-sm",
            type: "button",
            title: "预览文档",
            disabled: !href,
            onClick: () => previewAttachment(href, item.name || href),
          }, "预览"),
          el("a", {
            class: "cms-btn cms-btn-ghost cms-btn-sm",
            href: href || undefined,
            target: "_blank",
            rel: "noopener noreferrer",
            download: true,
            title: "下载原文件",
            "aria-disabled": href ? undefined : "true",
            onClick: event => { if (!href) event.preventDefault(); },
          }, "下载"),
          el("button", {
            class: "cms-icon-btn",
            type: "button",
            title: "删除",
            onClick: () => { items.splice(index, 1); onChange([...items]); render(); },
          }, "✕"))));
    });
    list.append(el("div", { class: "cms-row" },
      el("button", {
        class: "cms-btn cms-btn-ghost cms-btn-sm",
        type: "button",
        onClick: () => { items.push({ name: "", url: "" }); onChange([...items]); render(); },
      }, "+ 添加附件"),
      el("button", {
        class: "cms-btn cms-btn-ghost cms-btn-sm",
        type: "button",
        onClick: () => {
          const picker = el("input", { type: "file", multiple: true });
          picker.addEventListener("change", async () => {
            const files = [...(picker.files || [])];
            if (!files.length) return;
            const states = await uploadFiles(files);
            for (const state of states) {
              if (state.status === "done") items.push({ name: state.asset.name, url: state.asset.url, size: formatBytes(state.asset.size) });
            }
            onChange([...items]);
            render();
          });
          picker.click();
        },
      }, "上传附件")));
  }
  render();
  return field(label, list, hint);
}
