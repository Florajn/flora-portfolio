import { technicalArtTypes } from "../game-development-taxonomy.js";
import { BLOCK_TYPES, safeUrl, uid } from "../shared/blocks.js";

export const DESIGN_CATEGORIES = ["concept", "breakdown", "research", "note"];
export const DESIGN_TEMPLATES = ["concept", "breakdown", "note"];
export const DEV_CATEGORIES = ["gameplay", "ai-assisted", "game-ai", "art-workflow", "prototype", "engineering", "technical-art"];
export const DEV_STATUSES = ["completed", "in-progress", "experiment"];
export const CONTENT_KINDS = ["project", "design", "development"];
export const CONTENT_STATUSES = ["draft", "published", "archived"];

const BANNED = /烽火邮局|烽火\s*邮局|fire\s*post|firepost/i;

export class ValidationError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

const fail = message => {
  throw new ValidationError(message);
};

export function assertNoBannedContent(value, path = "内容") {
  const text = typeof value === "string" ? value : JSON.stringify(value ?? "");
  if (BANNED.test(text)) fail(`${path}包含《烽火邮局》相关素材，按站点要求禁止引入。`);
}

function text(value, max, label, { required = false, trim = true } = {}) {
  if (value === undefined || value === null) value = "";
  if (typeof value !== "string") fail(`${label}必须是文本。`);
  const output = trim ? value.trim() : value;
  if (required && !output) fail(`请填写${label}。`);
  if (output.length > max) fail(`${label}最多 ${max} 个字符。`);
  return output;
}

function int(value, fallback, min, max) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, Math.round(parsed)));
}

function media(value, label, { required = false } = {}) {
  const input = text(value, 1024, label);
  if (!input) {
    if (required) fail(`请填写${label}。`);
    return "";
  }
  const url = safeUrl(input);
  if (!url) fail(`${label}必须是以 / 开头的站内路径或 https 链接。`);
  return url;
}

function date(value, fallback) {
  if (value === undefined || value === null || value === "") return fallback;
  const input = String(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(input) || Number.isNaN(Date.parse(input))) {
    fail("日期格式必须为 YYYY-MM-DD。");
  }
  return input;
}

function listOfObjects(value, label, maxItems, map) {
  if (value === undefined || value === null || value === "") return [];
  if (!Array.isArray(value)) fail(`${label}必须是数组。`);
  if (value.length > maxItems) fail(`${label}最多 ${maxItems} 项。`);
  return value.map(map).filter(Boolean);
}

function normalizeBlocks(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) fail("内容模块必须是数组。");
  if (value.length > 80) fail("内容模块最多 80 个。");
  return value.map((block, index) => {
    if (!block || typeof block !== "object" || !BLOCK_TYPES.includes(block.type)) {
      fail(`第 ${index + 1} 个内容模块类型无效。`);
    }
    const id = typeof block.id === "string" && /^[a-z0-9_-]{1,40}$/i.test(block.id) ? block.id : uid();
    const base = { id, type: block.type };
    switch (block.type) {
      case "heading":
        return { ...base, text: text(block.text, 200, "模块标题", { required: true }), level: int(block.level, 2, 2, 4) };
      case "paragraph":
        return { ...base, text: text(block.text, 5000, "段落") };
      case "markdown":
        return { ...base, text: text(block.text, 20000, "Markdown 内容", { trim: false }) };
      case "table": {
        const headers = Array.isArray(block.headers) ? block.headers.slice(0, 8).map(cell => text(cell, 120, "表头")) : [];
        if (!headers.length) fail("表格至少需要一列表头。");
        const rows = Array.isArray(block.rows) ? block.rows.slice(0, 60) : [];
        return {
          ...base,
          headers,
          rows: rows.map(row => headers.map((_, index) => text(Array.isArray(row) ? row[index] ?? "" : "", 500, "表格单元格"))),
        };
      }
      case "code":
        return {
          ...base,
          label: text(block.label, 80, "代码标题"),
          language: text(block.language, 20, "代码语言").replace(/[^\w-]/g, ""),
          code: text(block.code, 20000, "代码内容", { trim: false }),
        };
      case "image":
        return { ...base, url: media(block.url, "图片地址", { required: true }), alt: text(block.alt, 160, "图片替代文本"), caption: text(block.caption, 200, "图片说明") };
      case "gallery":
        return {
          ...base,
          title: text(block.title, 120, "图片组标题"),
          items: listOfObjects(block.items, "图片组", 30, item => {
            const url = media(item?.url, "图片组图片");
            return url ? { url, caption: text(item?.caption, 200, "图片说明") } : null;
          }),
        };
      case "video":
        return {
          ...base,
          url: media(block.url, "视频地址", { required: true }),
          poster: media(block.poster, "视频封面"),
          caption: text(block.caption, 200, "视频说明"),
        };
      case "attachment":
        return {
          ...base,
          name: text(block.name, 160, "附件名称", { required: true }),
          url: media(block.url, "附件地址", { required: true }),
          size: text(block.size, 32, "附件大小"),
        };
      case "divider":
        return base;
      default:
        return base;
    }
  });
}

function normalizeLinks(value) {
  return listOfObjects(value, "项目链接", 20, item => {
    const url = media(item?.url, "项目链接");
    return url ? { label: text(item?.label, 80, "链接名称") || "查看链接", url } : null;
  });
}

function normalizeAttachments(value) {
  return listOfObjects(value, "附件", 20, item => {
    const url = media(item?.url, "附件地址");
    if (!url) return null;
    return {
      name: text(item?.name, 160, "附件名称") || "附件",
      url,
      size: text(item?.size, 32, "附件大小"),
      type: text(item?.type, 40, "附件类型"),
    };
  });
}

function normalizeScreenshots(value) {
  return listOfObjects(value, "工程截图", 12, item => {
    const url = media(item?.url, "截图地址");
    return url ? { url, caption: text(item?.caption, 140, "截图说明") } : null;
  });
}

function normalizeProject(input, existing = {}) {
  const data = { ...existing, ...input };
  data.title = text(data.title, 90, "作品标题", { required: true });
  data.slug = text(data.slug, 120, "链接别名");
  if (!data.category) data.category = "团队项目";
  data.category = text(data.category, 40, "作品分类", { required: true });
  for (const key of ["subtitle", "project_type", "role", "engine", "theme", "team_type", "duration", "status", "project_date", "tags", "intro", "responsibilities", "tools", "design_ideas", "dev_process", "challenges", "review", "attribution", "visual_materials", "platform", "gameplay", "systems", "levels", "interactions", "implementation", "iterations", "results", "publishStatus"]) {
    if (data[key] !== undefined) data[key] = text(data[key], 20000, key);
  }
  for (const key of ["cover_image", "video", "prototype", "architecture"]) {
    if (data[key] !== undefined) data[key] = media(data[key], key);
  }
  data.cover_image = data.cover_image || "";
  data.screenshots = normalizeScreenshots(data.screenshots);
  data.screenshotSet = normalizeScreenshots(data.screenshotSet);
  data.images = listOfObjects(data.images, "图片", 40, item => {
    const url = media(item?.url ?? item, "图片地址");
    return url ? { url, caption: text(item?.caption, 200, "图片说明") } : null;
  });
  data.attachments = normalizeAttachments(data.attachments);
  data.documents = normalizeAttachments(data.documents);
  data.links = normalizeLinks(data.links);
  data.videos = listOfObjects(data.videos, "视频", 20, item => {
    const url = media(item?.url ?? item, "视频地址");
    return url ? { url, caption: text(item?.caption, 200, "视频说明") } : null;
  });
  return data;
}

function normalizeDesign(input, existing = {}) {
  const data = { ...existing, ...input };
  data.title = text(data.title, 120, "文章标题", { required: true });
  data.slug = text(data.slug, 120, "链接别名");
  if (!DESIGN_CATEGORIES.includes(data.category)) fail("请选择有效的策划分类。");
  if (data.template && !DESIGN_TEMPLATES.includes(data.template)) fail("请选择有效的文章模板。");
  data.summary = text(data.summary, 600, "内容摘要");
  data.tags = text(data.tags, 300, "标签");
  data.publishDate = date(data.publishDate, new Date().toISOString().slice(0, 10));
  data.updatedDate = date(data.updatedDate, data.publishDate);
  data.readTime = int(data.readTime, 6, 1, 180);
  data.cover = media(data.cover, "封面图");
  data.images = listOfObjects(data.images, "图片", 40, item => {
    const url = media(item?.url ?? item, "图片地址");
    return url ? { url, caption: text(item?.caption, 200, "图片说明") } : null;
  });
  data.attachments = normalizeAttachments(data.attachments);
  data.blocks = normalizeBlocks(data.blocks);
  const body = text(data.body, 60000, "正文", { trim: false });
  data.body = body;
  data.order = int(data.order, 0, 0, 1e6);
  return data;
}

function normalizeGame(value, existing = {}) {
  if (value === undefined && !existing) return undefined;
  const source = { ...(existing || {}), ...(value && typeof value === "object" ? value : {}) };
  const buildId = /^[a-z0-9-]{4,64}$/.test(String(source.buildId || "")) ? String(source.buildId) : "";
  const entry = String(source.entry || "index.html").replace(/\\/g, "/").replace(/^\/+/, "");
  if (entry && (!/^[A-Za-z0-9._/-]+$/.test(entry) || entry.includes(".."))) {
    fail("试玩入口路径无效。");
  }
  const baseUrl = buildId ? "/games/" + buildId + "/" : "";
  const playUrl = media(source.playUrl, "试玩入口") || (buildId ? baseUrl + (entry || "index.html") : "");
  return {
    enabled: Boolean(source.enabled) && Boolean(playUrl || buildId),
    engine: "Unity WebGL",
    unityVersion: text(source.unityVersion, 60, "Unity 版本"),
    tags: Array.isArray(source.tags) ? text(source.tags.join(" · "), 240, "技术标签") : text(source.tags, 240, "技术标签"),
    buildId,
    baseUrl,
    entry: entry || "index.html",
    playUrl,
    volumeInterface: Boolean(source.volumeInterface),
    controls: text(source.controls, 6000, "操作说明", { trim: false }),
    objective: text(source.objective, 6000, "游戏目标与玩法", { trim: false }),
    tech: text(source.tech, 8000, "技术实现说明", { trim: false }),
    zipName: text(source.zipName, 160, "压缩包名称"),
    zipSize: int(source.zipSize, 0, 0, Number.MAX_SAFE_INTEGER),
    fileCount: int(source.fileCount, 0, 0, 100000),
    bytes: int(source.bytes, 0, 0, Number.MAX_SAFE_INTEGER),
    uploadedAt: text(source.uploadedAt, 40, "上传时间"),
    documents: normalizeAttachments(source.documents),
  };
}

function normalizeTags(value) {
  if (value === undefined || value === null || value === "") return [];
  const raw = Array.isArray(value) ? value : String(value).split(/[·,，、;；\n]+/);
  return raw.map(item => text(item, 24, "作品标签")).filter(Boolean).slice(0, 8);
}

function normalizeDevelopment(input, existing = {}) {
  const data = { ...existing, ...input };
  data.title = text(data.title, 90, "项目标题", { required: true });
  if (!DEV_CATEGORIES.includes(data.category)) fail("请选择有效的开发分类。");
  if (!DEV_STATUSES.includes(data.status)) fail("请选择有效的开发状态。");
  data.summary = text(data.summary, 360, "项目简介", { required: true });
  data.stack = text(data.stack, 240, "技术栈");
  data.tools = text(data.tools, 500, "技术工具");
  data.tags = normalizeTags(data.tags);
  data.cover = media(data.cover, "封面图");
  data.video = media(data.video, "介绍视频");
  data.architecture = media(data.architecture, "架构图");
  data.prototype = media(data.prototype, "原型链接");
  data.screenshots = normalizeScreenshots(data.screenshots);
  data.code = text(data.code, 12000, "代码展示", { trim: false });
  data.codeLabel = text(data.codeLabel, 80, "代码说明");
  data.workflow = text(data.workflow, 5000, "开发流程");
  data.aiUsage = text(data.aiUsage, 5000, "AI 使用说明");
  data.retrospective = text(data.retrospective, 5000, "技术复盘");
  data.projectType = text(data.projectType, 60, "项目类型");
  data.role = text(data.role, 60, "担任角色");
  data.duration = text(data.duration, 40, "项目周期");
  data.blocks = normalizeBlocks(data.blocks);
  data.links = normalizeLinks(data.links);
  data.attachments = normalizeAttachments(data.attachments);
  data.game = normalizeGame(data.game, existing.game);
  return data;
}

export function normalizeContent(kind, input, existing = null) {
  if (!CONTENT_KINDS.includes(kind)) fail("内容类型无效。");
  if (!input || typeof input !== "object" || Array.isArray(input)) fail("内容数据无效。");
  const existingData = existing?.data || {};
  const source = input.data && typeof input.data === "object" ? input.data : input;
  if (kind !== "project") assertNoBannedContent(source);
  let data;
  if (kind === "project") data = normalizeProject(source, existingData);
  else if (kind === "design") data = normalizeDesign(source, existingData);
  else data = normalizeDevelopment(source, existingData);
  if (kind !== "project") assertNoBannedContent(data);

  const status = CONTENT_STATUSES.includes(input.status) ? input.status : existing?.status || "draft";
  if (kind === "development" && data.category === "technical-art" && status === "published" && !technicalArtTypes.includes(data.projectType)) {
    fail("请选择 TA 主分类。");
  }
  const pinned = typeof input.pinned === "boolean" ? input.pinned : Boolean(existing?.pinned);
  const sortOrder = int(input.sortOrder ?? input.order, existing?.sortOrder ?? 0, 0, 1e6);
  const category = kind === "project" ? data.category : data.category;
  return {
    kind,
    title: data.title,
    category,
    status,
    pinned,
    sortOrder,
    slug: data.slug || "",
    data,
  };
}
