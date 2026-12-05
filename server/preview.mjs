import { verifyPreviewToken } from "./auth.mjs";
import { escapeHtml, renderAttachmentList, renderBlocks, renderMarkdown } from "../shared/blocks.js";
import { sendText } from "./http.mjs";

const STYLE = `
  :root { color-scheme: light; }
  * { box-sizing: border-box; }
  body { margin: 0; background: #F4F4F2; color: #161616; font-family: "Inter", "Noto Sans SC", system-ui, sans-serif; }
  .bar { position: sticky; top: 0; z-index: 5; display: flex; align-items: center; gap: 12px; padding: 10px 24px;
    background: #0B0B0C; color: #EDEDED; font-size: 12px; letter-spacing: .08em; }
  .bar b { color: #C8FF00; font-weight: 600; }
  .bar span { opacity: .6; }
  main { max-width: 880px; margin: 0 auto; padding: 48px 24px 96px; background: #fff; min-height: 100vh;
    box-shadow: 0 0 0 1px #E4E4E0; }
  h1 { font-size: 34px; line-height: 1.25; margin: 8px 0 12px; }
  .meta { display: flex; flex-wrap: wrap; gap: 10px; font-size: 11px; letter-spacing: .12em; color: #777; text-transform: uppercase; }
  .badge { padding: 3px 8px; border: 1px solid #D8FF5E; background: #F6FFD9; color: #3F4A00; }
  .summary { font-size: 15px; line-height: 1.9; color: #555; margin: 18px 0 28px; }
  .cover { width: 100%; border: 1px solid #E4E4E0; margin: 12px 0 28px; }
  h2 { font-size: 20px; margin: 36px 0 12px; padding-top: 18px; border-top: 1px solid #ECECE8; }
  h3 { font-size: 16px; margin: 26px 0 10px; }
  p, li, td, th { font-size: 14.5px; line-height: 1.9; }
  .cms-p { margin: 0 0 14px; }
  .cms-figure { margin: 22px 0; }
  .cms-figure img { max-width: 100%; display: block; border: 1px solid #E4E4E0; }
  figcaption { font-size: 12px; color: #777; margin-top: 8px; }
  .cms-gallery-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 14px; }
  .cms-gallery img { width: 100%; aspect-ratio: 16/10; object-fit: cover; }
  .cms-pre { background: #111; color: #E8E8E8; padding: 16px; overflow: auto; font-size: 12.5px; line-height: 1.7; }
  .cms-table { width: 100%; border-collapse: collapse; }
  .cms-table th, .cms-table td { border: 1px solid #E0E0DA; padding: 8px 10px; text-align: left; }
  .cms-table th { background: #F7F8F3; }
  .cms-divider { border: 0; border-top: 1px solid #E0E0DA; margin: 30px 0; }
  .cms-attachment a { color: #3F6212; }
  .cms-attachments { list-style: none; margin: 12px 0; padding: 0; }
  .cms-attachment { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-bottom: 6px; padding: 8px 12px; border: 1px solid #E4E4E0; }
  .cms-attachment-name { flex: 1 1 12rem; min-width: 0; overflow-wrap: anywhere; }
  .cms-attachment-size { color: #777; font-size: 12px; }
  .cms-attachment-actions { display: inline-flex; gap: 6px; margin-left: auto; }
  .cms-attachment-actions a { display: inline-flex; align-items: center; min-height: 30px; padding: 2px 10px; border: 1px solid #DDE6D6; border-radius: 4px; background: #fff; color: #3F6212; font-size: 12.5px; text-decoration: none; }
  .cms-attachment-actions a:hover { background: #EAF5DF; }
  .cms-video video { max-width: 100%; }
  blockquote { margin: 18px 0; padding: 10px 16px; border-left: 3px solid #C8FF00; background: #FAFBF5; color: #555; }
  a { color: #3F6212; }
  .draft-hint { margin-top: 56px; padding: 14px 16px; background: #FFFBE6; border: 1px solid #F0E6A8; font-size: 12px; color: #6B5B00; }
`;

function detailFields(item) {
  const data = item.data || {};
  const blocks = Array.isArray(data.blocks) && data.blocks.length ? renderBlocks(data.blocks) : "";
  const sections = [];
  if (item.kind === "development") {
    if (data.summary) sections.push(`<p class="summary">${escapeHtml(data.summary)}</p>`);
    if (data.stack) sections.push(`<h2>技术栈</h2><p>${escapeHtml(data.stack)}</p>`);
    if (data.tools) sections.push(`<h2>技术工具</h2><p>${escapeHtml(data.tools)}</p>`);
    if (blocks) sections.push(`<h2>正文</h2>${blocks}`);
    if (data.workflow) sections.push(`<h2>开发流程</h2><p>${escapeHtml(data.workflow)}</p>`);
    if (data.aiUsage) sections.push(`<h2>AI 工具使用说明</h2><p>${escapeHtml(data.aiUsage)}</p>`);
    if (data.retrospective) sections.push(`<h2>技术复盘</h2><p>${escapeHtml(data.retrospective)}</p>`);
    if (Array.isArray(data.links) && data.links.length) {
      sections.push(`<h2>项目链接</h2><ul>${data.links
        .map(link => `<li><a href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)}</a></li>`)
        .join("")}</ul>`);
    }
    if (Array.isArray(data.attachments) && data.attachments.length) {
      sections.push(`<h2>附件</h2>${renderAttachmentList(data.attachments)}`);
    }
  } else if (item.kind === "design") {
    if (data.summary) sections.push(`<p class="summary">${escapeHtml(data.summary)}</p>`);
    if (blocks) sections.push(blocks);
    if (!blocks && data.body) sections.push(renderMarkdown(data.body));
    if (Array.isArray(data.attachments) && data.attachments.length) {
      sections.push(`<h2>附件</h2>${renderAttachmentList(data.attachments)}`);
    }
  } else {
    if (data.intro) sections.push(`<p class="summary">${escapeHtml(data.intro)}</p>`);
    for (const [label, key] of [
      ["项目类型", "project_type"],
      ["担任角色", "role"],
      ["开发引擎", "engine"],
      ["项目周期", "duration"],
      ["技术工具", "tools"],
      ["职责与成果", "responsibilities"],
      ["设计思路", "design_ideas"],
      ["开发过程", "dev_process"],
      ["难点与挑战", "challenges"],
      ["复盘总结", "review"],
    ]) {
      if (data[key]) sections.push(`<h2>${label}</h2><p>${escapeHtml(data[key])}</p>`);
    }
    const documents = renderAttachmentList(data.documents);
    if (documents) sections.push(`<h2>文档</h2>${documents}`);
  }
  return sections.join("\n");
}

export async function handlePreview(ctx, req, res, url) {
  const match = /^\/api\/preview\/([^/]+)\/([^/]+)$/.exec(url.pathname);
  if (!match) return false;
  if (req.method !== "GET") {
    sendText(res, 405, "Method not allowed");
    return true;
  }
  const kind = decodeURIComponent(match[1]);
  const id = decodeURIComponent(match[2]);
  if (!["project", "design", "development"].includes(kind)) {
    sendText(res, 404, "内容不存在。");
    return true;
  }
  const token = url.searchParams.get("token") || "";
  if (!verifyPreviewToken(ctx.config.sessionSecret, `${kind}:${id}`, token)) {
    sendText(res, 403, "预览链接无效或已过期。");
    return true;
  }
  const item = await ctx.store.getContent(id, { kind });
  if (!item) {
    sendText(res, 404, "内容不存在。");
    return true;
  }
  const data = item.data || {};
  const cover = data.cover || data.cover_image || "";
  const paper = `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width, initial-scale=1.0">
<meta name="robots" content="noindex, nofollow"><title>预览 · ${escapeHtml(item.title)}</title><style>${STYLE}</style></head>
<body>
<div class="bar"><b>草稿预览</b><span>${escapeHtml(item.kind)} · ${escapeHtml(item.status)}</span><span>此页面不对外公开</span></div>
<main>
  <div class="meta"><span>${escapeHtml(item.category)}</span><span class="badge">${escapeHtml(item.status === "published" ? "已发布副本" : "未发布")}</span></div>
  <h1>${escapeHtml(item.title)}</h1>
  ${cover ? `<img class="cover" src="${escapeHtml(cover)}" alt="">` : ""}
  ${detailFields(item)}
  <div class="draft-hint">该页面通过一次性签名链接生成，仅用于后台预览，请勿分享。刷新前台页面不会读取此内容。</div>
</main>
<script type="module" src="/shared/attachment-preview.js"></script>
</body></html>`;
  sendText(res, 200, paper, {
    "Content-Type": "text/html; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Security-Policy": "default-src 'self' https:; img-src 'self' https: data:; media-src 'self' https:; style-src 'unsafe-inline'; frame-ancestors 'none'",
    "X-Robots-Tag": "noindex, nofollow",
  });
  return true;
}
