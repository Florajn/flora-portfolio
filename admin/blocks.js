import { BLOCK_LABELS, BLOCK_TYPES, emptyBlock } from "/shared/blocks.js";
import { el } from "./ui.js";
import { textField, textareaField, selectField, mediaField, imageListField, pickMedia } from "./fields.js";

export function blocksEditor(initial, onChange) {
  const blocks = Array.isArray(initial) ? initial : [];
  const root = el("div", { class: "cms-blocks" });
  let dragIndex = -1;

  const emit = () => onChange(blocks);
  const structural = () => {
    emit();
    render();
  };

  function render() {
    root.innerHTML = "";
    if (!blocks.length) {
      root.append(el("p", { class: "cms-blocks-empty" }, "还没有内容模块。点击下方按钮添加标题、段落、图片或表格。"));
    }
    blocks.forEach((block, index) => {
      const card = el("article", { class: "cms-block", draggable: "true", "data-id": block.id });
      card.addEventListener("dragstart", event => {
        dragIndex = index;
        card.classList.add("is-dragging");
        event.dataTransfer.effectAllowed = "move";
        event.dataTransfer.setData("text/plain", block.id);
      });
      card.addEventListener("dragend", () => {
        dragIndex = -1;
        card.classList.remove("is-dragging");
        root.querySelectorAll(".is-drop-target").forEach(node => node.classList.remove("is-drop-target"));
      });
      card.addEventListener("dragover", event => {
        event.preventDefault();
        card.classList.add("is-drop-target");
      });
      card.addEventListener("dragleave", () => card.classList.remove("is-drop-target"));
      card.addEventListener("drop", event => {
        event.preventDefault();
        card.classList.remove("is-drop-target");
        if (dragIndex < 0 || dragIndex === index) return;
        const [moved] = blocks.splice(dragIndex, 1);
        blocks.splice(index, 0, moved);
        structural();
      });

      const head = el("header", { class: "cms-block-head" },
        el("span", { class: "cms-drag-handle", title: "拖拽排序" }, "⠿"),
        el("strong", {}, BLOCK_LABELS[block.type] || block.type),
        el("span", { class: "cms-block-index" }, String(index + 1).padStart(2, "0")),
        el("div", { class: "cms-block-actions" },
          el("button", { class: "cms-icon-btn", type: "button", title: "上移", onClick: () => move(index, -1) }, "↑"),
          el("button", { class: "cms-icon-btn", type: "button", title: "下移", onClick: () => move(index, 1) }, "↓"),
          el("button", {
            class: "cms-icon-btn",
            type: "button",
            title: "删除模块",
            onClick: () => {
              blocks.splice(index, 1);
              structural();
            },
          }, "✕")));

      const body = el("div", { class: "cms-block-body" });
      body.append(...editorFor(block, emit));
      card.append(head, body);
      root.append(card);
    });

    const addBar = el("div", { class: "cms-block-add" });
    addBar.append(el("span", { class: "cms-field-label" }, "添加模块"));
    for (const type of BLOCK_TYPES) {
      addBar.append(el("button", {
        class: "cms-btn cms-btn-ghost cms-btn-sm",
        type: "button",
        onClick: () => {
          blocks.push(emptyBlock(type));
          structural();
        },
      }, "+ " + BLOCK_LABELS[type]));
    }
    root.append(addBar);
  }

  function move(index, delta) {
    const target = index + delta;
    if (target < 0 || target >= blocks.length) return;
    [blocks[index], blocks[target]] = [blocks[target], blocks[index]];
    structural();
  }

  function editorFor(block, emitChange) {
    switch (block.type) {
      case "heading":
        return [
          textField("标题文字", block.text, value => { block.text = value; emitChange(); }),
          selectField("层级", block.level || 2, [
            { value: 2, label: "H2 · 章节标题" },
            { value: 3, label: "H3 · 小节标题" },
            { value: 4, label: "H4 · 次级标题" },
          ], value => { block.level = Number(value); emitChange(); }),
        ];
      case "paragraph":
        return [textareaField("段落内容", block.text, value => { block.text = value; emitChange(); }, { rows: 4, hint: "支持 **加粗**、*斜体*、`代码` 与 [链接](https://…)" })];
      case "markdown":
        return [textareaField("Markdown 内容", block.text, value => { block.text = value; emitChange(); }, { rows: 10, mono: true, hint: "支持标题、列表、引用、表格、代码块与图片" })];
      case "table": {
        const wrap = el("div", { class: "cms-table-editor" });
        const headerRow = el("div", { class: "cms-table-row" });
        block.headers.forEach((header, column) => {
          headerRow.append(el("input", {
            class: "cms-input",
            value: header,
            placeholder: "表头 " + (column + 1),
            onInput: event => { block.headers[column] = event.target.value; emitChange(); },
          }));
        });
        wrap.append(headerRow);
        block.rows.forEach((row, rowIndex) => {
          const rowNode = el("div", { class: "cms-table-row" });
          block.headers.forEach((_, column) => {
            rowNode.append(el("input", {
              class: "cms-input",
              value: row[column] ?? "",
              onInput: event => {
                row[column] = event.target.value;
                emitChange();
              },
            }));
          });
          rowNode.append(el("button", {
            class: "cms-icon-btn",
            type: "button",
            title: "删除该行",
            onClick: () => { block.rows.splice(rowIndex, 1); emitChange(); render(); },
          }, "✕"));
          wrap.append(rowNode);
        });
        wrap.append(el("div", { class: "cms-row" },
          el("button", {
            class: "cms-btn cms-btn-ghost cms-btn-sm",
            type: "button",
            onClick: () => { block.rows.push(block.headers.map(() => "")); emitChange(); render(); },
          }, "+ 添加行"),
          el("button", {
            class: "cms-btn cms-btn-ghost cms-btn-sm",
            type: "button",
            onClick: () => {
              block.headers.push("列 " + (block.headers.length + 1));
              block.rows.forEach(row => row.push(""));
              emitChange();
              render();
            },
          }, "+ 添加列")));
        return [wrap];
      }
      case "code":
        return [
          textField("代码说明", block.label, value => { block.label = value; emitChange(); }, { placeholder: "可选，例如：核心状态机" }),
          textField("语言标记", block.language, value => { block.language = value; emitChange(); }, { placeholder: "js / ts / csharp / lua…", mono: true }),
          textareaField("代码", block.code, value => { block.code = value; emitChange(); }, { rows: 12, mono: true }),
        ];
      case "image":
        return [
          mediaField("图片", block.url, value => { block.url = value; emitChange(); }),
          textField("替代文本", block.alt, value => { block.alt = value; emitChange(); }),
          textField("图片说明", block.caption, value => { block.caption = value; emitChange(); }),
        ];
      case "gallery":
        return [
          textField("图片组标题", block.title, value => { block.title = value; emitChange(); }),
          imageListField("图片列表", block.items, value => { block.items = value; emitChange(); }, { hint: "支持从素材库批量添加，手机端自动懒加载" }),
        ];
      case "video":
        return [
          mediaField("视频地址", block.url, value => { block.url = value; emitChange(); }, { accept: "video", hint: "支持 MP4/WebM；超过 200MB 会自动分片上传" }),
          mediaField("视频封面", block.poster, value => { block.poster = value; emitChange(); }),
          textField("视频说明", block.caption, value => { block.caption = value; emitChange(); }),
        ];
      case "attachment": {
        const nameInput = textField("附件名称", block.name, value => { block.name = value; emitChange(); });
        const urlInput = textField("附件地址", block.url, value => { block.url = value; emitChange(); }, { mono: true });
        const choose = el("button", {
          class: "cms-btn cms-btn-ghost cms-btn-sm",
          type: "button",
          onClick: async () => {
            const asset = await pickMedia({ accept: "file" });
            if (asset) {
              block.url = asset.url;
              if (!block.name) block.name = asset.name;
              if (!block.size) block.size = Math.round(asset.size / 1024) + " KB";
              emitChange();
              render();
            }
          },
        }, "从素材库选择附件");
        return [nameInput, urlInput, el("div", { class: "cms-row" }, choose)];
      }
      case "divider":
        return [el("p", { class: "cms-muted" }, "分割线用于分隔正文段落，无需填写内容。")];
      default:
        return [el("p", { class: "cms-muted" }, "未知模块类型。")];
    }
  }

  render();
  return root;
}
