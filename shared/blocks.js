import { cardImageSizes, publicImageProps, publicVideoPoster } from "./public-media.js?v=img2";

/**
 * FLORA CMS 共享内容渲染器
 * 同构模块：服务端预览、后台实时预览、前台详情页共用，保证三端一致。
 * 纯 ESM、零依赖、不使用任何 Node / DOM 专有 API。
 */

export const BLOCK_TYPES = [
  "heading",
  "paragraph",
  "markdown",
  "table",
  "code",
  "image",
  "gallery",
  "video",
  "attachment",
  "divider",
];

export const BLOCK_LABELS = {
  heading: "标题",
  paragraph: "段落",
  markdown: "Markdown",
  table: "表格",
  code: "代码块",
  image: "图片",
  gallery: "图片组",
  video: "视频",
  attachment: "附件",
  divider: "分割线",
};

export function uid(prefix = "b") {
  return prefix + Math.random().toString(36).slice(2, 10);
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/** 仅允许 https、站内绝对路径与显式 http 开发地址，阻断 javascript: / data: 等协议。 */
export function safeUrl(value) {
  const input = String(value ?? "").trim();
  if (!input) return "";
  if (input.startsWith("//") || /[\s\\]/.test(input)) return "";
  if (input.startsWith("/")) {
    try {
      const parsed = new URL(input, "https://flora.local");
      if (parsed.origin !== "https://flora.local") return "";
      return parsed.pathname + parsed.search + parsed.hash;
    } catch {
      return "";
    }
  }
  try {
    const parsed = new URL(input);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.href;
    }
  } catch {}
  return "";
}

function imageAttributes(url, sizes) {
  const props = publicImageProps(url, sizes);
  return Object.entries(props).map(([name, value]) =>
    (name === "srcSet" ? "srcset" : name) + '="' + escapeHtml(value) + '"').join(" ");
}

function inline(text) {
  let html = escapeHtml(text);
  html = html.replace(/`([^`]+)`/g, (_, code) => `<code>${code}</code>`);
  html = html.replace(/!\[([^\]]*)\]\(([^)\s]+)\)/g, (_, alt, url) => {
    const href = safeUrl(url);
    return href ? `<img ${imageAttributes(href)} alt="${alt}" loading="lazy" decoding="async">` : alt;
  });
  html = html.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, label, url) => {
    const href = safeUrl(url);
    if (!href) return label;
    return `<a href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`;
  });
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
  html = html.replace(/~~([^~]+)~~/g, "<del>$1</del>");
  return html.replace(/\n/g, "<br>");
}

function isTableSeparator(line) {
  return /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(line);
}

function splitRow(line) {
  return line
    .trim()
    .replace(/^\|/, "")
    .replace(/\|$/, "")
    .split("|")
    .map(cell => cell.trim());
}

/** 轻量 Markdown 渲染：标题、列表、引用、代码块、表格、图片、分割线、段落。 */
export function renderMarkdown(markdown) {
  const lines = String(markdown ?? "").replace(/\r\n?/g, "\n").split("\n");
  const out = [];
  let i = 0;
  let paragraph = [];

  const flush = () => {
    if (paragraph.length) {
      out.push(`<p>${inline(paragraph.join("\n"))}</p>`);
      paragraph = [];
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) {
      flush();
      i += 1;
      continue;
    }
    if (/^```/.test(line)) {
      flush();
      const language = line.slice(3).trim();
      const body = [];
      i += 1;
      while (i < lines.length && !/^```/.test(lines[i])) body.push(lines[i++]);
      i += 1;
      out.push(
        `<pre class="cms-pre"${language ? ` data-language="${escapeHtml(language)}"` : ""}><code>${escapeHtml(body.join("\n"))}</code></pre>`,
      );
      continue;
    }
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (heading) {
      flush();
      const level = Math.min(6, heading[1].length + 1);
      out.push(`<h${level}>${inline(heading[2])}</h${level}>`);
      i += 1;
      continue;
    }
    if (/^\s*(---+|\*\*\*+)\s*$/.test(line)) {
      flush();
      out.push('<hr class="cms-divider">');
      i += 1;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      flush();
      const body = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) body.push(lines[i++].replace(/^\s*>\s?/, ""));
      out.push(`<blockquote>${inline(body.join("\n"))}</blockquote>`);
      continue;
    }
    if (/^\s*([-*+])\s+/.test(line)) {
      flush();
      const items = [];
      while (i < lines.length && /^\s*([-*+])\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*([-*+])\s+/, ""));
      out.push(`<ul>${items.map(item => `<li>${inline(item)}</li>`).join("")}</ul>`);
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      flush();
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) items.push(lines[i++].replace(/^\s*\d+[.)]\s+/, ""));
      out.push(`<ol>${items.map(item => `<li>${inline(item)}</li>`).join("")}</ol>`);
      continue;
    }
    if (line.includes("|") && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      flush();
      const headers = splitRow(line);
      i += 2;
      const rows = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(splitRow(lines[i++]));
      out.push(renderTable(headers, rows));
      continue;
    }
    paragraph.push(line);
    i += 1;
  }
  flush();
  return out.join("\n");
}

function renderTable(headers, rows) {
  const head = headers.map(cell => `<th>${inline(cell)}</th>`).join("");
  const body = rows
    .map(row => `<tr>${headers.map((_, index) => `<td>${inline(row[index] ?? "")}</td>`).join("")}</tr>`)
    .join("");
  return `<div class="cms-table-wrap"><table class="cms-table"><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderVideo(url, poster, caption) {
  const src = safeUrl(url);
  if (!src) return "";
  const posterUrl = publicVideoPoster(safeUrl(poster));
  const isFile = /\.(mp4|webm|ogg|mov|m4v)(\?|#|$)/i.test(src);
  const media = isFile
    ? `<video controls preload="none" playsinline${posterUrl ? ` poster="${escapeHtml(posterUrl)}"` : ""} src="${escapeHtml(src)}"></video>`
    : `<a class="cms-embed" href="${escapeHtml(src)}" target="_blank" rel="noopener noreferrer">打开视频 ↗</a>`;
  return `<figure class="cms-figure cms-video">${media}${caption ? `<figcaption>${inline(caption)}</figcaption>` : ""}</figure>`;
}

export function blockToHtml(block) {
  if (!block || typeof block !== "object") return "";
  switch (block.type) {
    case "heading": {
      const level = Math.min(4, Math.max(2, Number(block.level) || 2));
      return `<h${level} class="cms-heading">${inline(block.text ?? "")}</h${level}>`;
    }
    case "paragraph":
      return `<p class="cms-p">${inline(block.text ?? "")}</p>`;
    case "markdown":
      return `<div class="cms-markdown">${renderMarkdown(block.text ?? "")}</div>`;
    case "table": {
      const headers = Array.isArray(block.headers) ? block.headers : [];
      const rows = Array.isArray(block.rows) ? block.rows : [];
      if (!headers.length) return "";
      return renderTable(headers.map(String), rows.map(row => (Array.isArray(row) ? row : [])));
    }
    case "code": {
      const code = String(block.code ?? "");
      const label = block.label ? `<figcaption>${inline(block.label)}</figcaption>` : "";
      const language = block.language ? ` data-language="${escapeHtml(block.language)}"` : "";
      return `<figure class="cms-figure cms-code">${label}<pre class="cms-pre"${language}><code>${escapeHtml(code)}</code></pre></figure>`;
    }
    case "image": {
      const src = safeUrl(block.url);
      if (!src) return "";
      const caption = block.caption ? `<figcaption>${inline(block.caption)}</figcaption>` : "";
      return `<figure class="cms-figure"><a href="${escapeHtml(src)}" target="_blank" rel="noopener noreferrer"><img ${imageAttributes(src)} alt="${escapeHtml(block.alt || block.caption || "")}" loading="lazy" decoding="async"></a>${caption}</figure>`;
    }
    case "gallery": {
      const items = (Array.isArray(block.items) ? block.items : []).filter(item => safeUrl(item?.url));
      if (!items.length) return "";
      const title = block.title ? `<h3 class="cms-gallery-title">${inline(block.title)}</h3>` : "";
      const figures = items
        .map(
          item =>
            `<figure class="cms-figure"><a href="${escapeHtml(safeUrl(item.url))}" target="_blank" rel="noopener noreferrer"><img ${imageAttributes(safeUrl(item.url), cardImageSizes)} alt="${escapeHtml(item.caption || "")}" loading="lazy" decoding="async"></a>${item.caption ? `<figcaption>${inline(item.caption)}</figcaption>` : ""}</figure>`,
        )
        .join("");
      return `<section class="cms-gallery">${title}<div class="cms-gallery-grid">${figures}</div></section>`;
    }
    case "video":
      return renderVideo(block.url, block.poster, block.caption);
    case "attachment": {
      const href = safeUrl(block.url);
      if (!href) return "";
      const size = block.size ? `<span class="cms-attachment-size">${escapeHtml(block.size)}</span>` : "";
      return `<p class="cms-attachment"><span class="cms-attachment-name">📎 ${escapeHtml(block.name || "附件")}</span>${size}${attachmentActions(block.name || "附件", href)}</p>`;
    }
    case "divider":
      return '<hr class="cms-divider">';
    default:
      return "";
  }
}

export function renderBlocks(blocks) {
  if (!Array.isArray(blocks)) return "";
  return blocks.map(blockToHtml).filter(Boolean).join("\n");
}

/** 文档统一提供“预览”与“下载”两个入口；预览链接由 shared/attachment-preview.js 接管。 */
function attachmentActions(name, href) {
  return '<span class="cms-attachment-actions">' +
    `<a class="cms-attachment-preview" href="${escapeHtml(href)}" target="_blank" rel="noopener noreferrer" data-preview-url="${escapeHtml(href)}" data-preview-name="${escapeHtml(name)}">预览</a>` +
    `<a class="cms-attachment-download" href="${escapeHtml(href)}" download>下载</a>` +
    "</span>";
}

/** 渲染附件列表（开发附件、设计附件、项目文档共用），每项可选择预览或下载。 */
export function renderAttachmentList(items) {
  const list = (Array.isArray(items) ? items : []).filter(item => safeUrl(item?.url));
  if (!list.length) return "";
  return `<ul class="cms-attachments">${list
    .map(item => {
      const href = safeUrl(item.url);
      const name = item.name || "附件";
      const size = item.size ? `<span class="cms-attachment-size">${escapeHtml(item.size)}</span>` : "";
      return `<li class="cms-attachment"><span class="cms-attachment-name">📎 ${escapeHtml(name)}</span>${size}${attachmentActions(name, href)}</li>`;
    })
    .join("")}</ul>`;
}

/** 把块内容序列化为 Markdown，供设计文章等 Markdown 前台渲染。 */
export function blocksToMarkdown(blocks) {
  if (!Array.isArray(blocks)) return "";
  return blocks
    .map(block => {
      if (!block) return "";
      switch (block.type) {
        case "heading":
          return `${"#".repeat(Math.min(4, Math.max(2, Number(block.level) || 2)))} ${block.text ?? ""}`;
        case "paragraph":
          return block.text ?? "";
        case "markdown":
          return block.text ?? "";
        case "table": {
          const headers = Array.isArray(block.headers) ? block.headers : [];
          if (!headers.length) return "";
          const rows = (Array.isArray(block.rows) ? block.rows : []).map(row => (Array.isArray(row) ? row : []));
          const line = cells => `| ${headers.map((_, index) => String(cells[index] ?? "").replace(/\|/g, "\\|")).join(" | ")} |`;
          return [line(headers), `| ${headers.map(() => "---").join(" | ")} |`, ...rows.map(line)].join("\n");
        }
        case "code": {
          const fence = "```";
          return `${block.label ? `**${block.label}**\n\n` : ""}${fence}${block.language || ""}\n${block.code ?? ""}\n${fence}`;
        }
        case "image":
          return safeUrl(block.url) ? `![${block.alt || block.caption || ""}](${safeUrl(block.url)})${block.caption ? `\n\n_${block.caption}_` : ""}` : "";
        case "gallery": {
          const items = (Array.isArray(block.items) ? block.items : []).filter(item => safeUrl(item?.url));
          if (!items.length) return "";
          const heading = block.title ? `### ${block.title}\n\n` : "";
          return heading + items.map(item => `![${item.caption || ""}](${safeUrl(item.url)})`).join("\n\n");
        }
        case "video":
          return safeUrl(block.url) ? `[${block.caption || "观看视频"}](${safeUrl(block.url)})` : "";
        case "attachment":
          return safeUrl(block.url) ? `[📎 ${block.name || "附件"}](${safeUrl(block.url)})` : "";
        case "divider":
          return "---";
        default:
          return "";
      }
    })
    .filter(Boolean)
    .join("\n\n");
}

export function emptyBlock(type) {
  switch (type) {
    case "heading":
      return { id: uid(), type, text: "", level: 2 };
    case "paragraph":
      return { id: uid(), type, text: "" };
    case "markdown":
      return { id: uid(), type, text: "" };
    case "table":
      return { id: uid(), type, headers: ["列一", "列二"], rows: [["", ""], ["", ""]] };
    case "code":
      return { id: uid(), type, label: "", language: "", code: "" };
    case "image":
      return { id: uid(), type, url: "", alt: "", caption: "" };
    case "gallery":
      return { id: uid(), type, title: "", items: [] };
    case "video":
      return { id: uid(), type, url: "", poster: "", caption: "" };
    case "attachment":
      return { id: uid(), type, name: "", url: "", size: "" };
    case "divider":
      return { id: uid(), type };
    default:
      return { id: uid(), type: "paragraph", text: "" };
  }
}
