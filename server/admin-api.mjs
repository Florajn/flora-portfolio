import {
  clearSessionCookie,
  createSessionToken,
  issueSessionCookie,
  readSession,
  verifyPassword,
  previewToken,
} from "./auth.mjs";
import { clientIp, HttpError, originAllowed, readJson, sendJson } from "./http.mjs";
import { normalizeContent, CONTENT_KINDS } from "./validate.mjs";
import { blocksToMarkdown } from "../shared/blocks.js";

const attempts = new Map();

function loginAllowed(ip) {
  const now = Date.now();
  const record = attempts.get(ip);
  if (!record || record.resetAt < now) {
    attempts.set(ip, { count: 1, resetAt: now + 15 * 60 * 1000 });
    return true;
  }
  record.count += 1;
  return record.count <= 5;
}

function loginSucceeded(ip) {
  attempts.delete(ip);
}

function requireAdmin(ctx, req, res) {
  const session = readSession(req, ctx.config);
  if (!session) {
    sendJson(res, 401, { success: false, error: "未登录或会话已过期。" });
    return false;
  }
  return true;
}

function guard(ctx, req, res) {
  if (!requireAdmin(ctx, req, res)) return false;
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !originAllowed(req, ctx.config.siteUrl)) {
    sendJson(res, 403, { success: false, error: "跨站请求被拒绝。" });
    return false;
  }
  return true;
}

function prepareData(kind, data) {
  const output = { ...data };
  if (kind === "design" && Array.isArray(output.blocks) && output.blocks.length) {
    output.body = blocksToMarkdown(output.blocks);
  }
  return output;
}

async function login(ctx, req, res) {
  if (!ctx.config.adminPasswordHash && !(await ctx.store.findAdmin(ctx.config.adminEmail))) {
    sendJson(res, 503, {
      success: false,
      error: "管理员尚未配置。请设置 ADMIN_EMAIL 与 ADMIN_PASSWORD_HASH（npm run hash-password）。",
    });
    return;
  }
  const ip = clientIp(req);
  if (!loginAllowed(ip)) {
    sendJson(res, 429, { success: false, error: "尝试次数过多，请 15 分钟后再试。" });
    return;
  }
  let payload;
  try {
    payload = await readJson(req, 4096);
  } catch (error) {
    sendJson(res, error.status || 400, { success: false, error: error.message });
    return;
  }
  const email = String(payload.email || "").trim().toLowerCase();
  const password = String(payload.password || "");
  if (!email || !password || password.length > 256) {
    sendJson(res, 401, { success: false, error: "邮箱或密码不正确。" });
    return;
  }
  const envEmail = ctx.config.adminEmail;
  let user = await ctx.store.findAdmin(email);
  if (!user && email === envEmail && ctx.config.adminPasswordHash) {
    user = { email, passwordHash: ctx.config.adminPasswordHash, role: "admin" };
  }
  const ok = user ? await verifyPassword(password, user.passwordHash) : false;
  if (!ok) {
    sendJson(res, 401, { success: false, error: "邮箱或密码不正确。" });
    return;
  }
  if (email === envEmail && ctx.config.adminPasswordHash && !(await ctx.store.findAdmin(email))) {
    await ctx.store.ensureAdmin(email, ctx.config.adminPasswordHash);
  }
  loginSucceeded(ip);
  const token = createSessionToken(ctx.config.sessionSecret, ctx.config.sessionTtlSeconds);
  sendJson(res, 200, { success: true, data: { email, role: user.role || "admin" } }, {
    "Set-Cookie": issueSessionCookie(ctx.config, token),
  });
}

function taxonomy() {
  return {
    kinds: CONTENT_KINDS,
    designCategories: [
      { value: "concept", label: "概念设计" },
      { value: "breakdown", label: "游戏拆解" },
      { value: "research", label: "技术研究" },
      { value: "note", label: "开发笔记" },
    ],
    designTemplates: [
      { value: "concept", label: "概念型" },
      { value: "breakdown", label: "拆解型" },
      { value: "note", label: "笔记型" },
    ],
    developmentCategories: [
      { value: "gameplay", label: "游戏功能开发" },
      { value: "ai-assisted", label: "AI辅助游戏开发" },
      { value: "game-ai", label: "游戏内AI应用" },
      { value: "art-workflow", label: "AI美术与资产工作流" },
      { value: "prototype", label: "可玩技术原型" },
      { value: "engineering", label: "工程测试与优化" },
      { value: "technical-art", label: "TA 技术美术" },
    ],
    developmentStatuses: [
      { value: "completed", label: "已完成" },
      { value: "in-progress", label: "开发中" },
      { value: "experiment", label: "技术实验" },
    ],
    projectCategories: ["团队项目", "独立开发", "商业项目", "练习项目"],
  };
}

function settingsFrom(body) {
  const output = {};
  const strings = {
    siteName: 80,
    tagline: 160,
    seoDescription: 400,
    contactEmail: 120,
    footerNote: 200,
    analyticsEndpoint: 300,
    developmentEndpoint: 300,
  };
  for (const [key, max] of Object.entries(strings)) {
    if (body[key] === undefined) continue;
    if (typeof body[key] !== "string") throw new HttpError(400, `${key} 必须是文本。`);
    output[key] = body[key].trim().slice(0, max);
  }
  if (body.socialLinks !== undefined) {
    if (!Array.isArray(body.socialLinks) || body.socialLinks.length > 12) throw new HttpError(400, "社交链接格式无效。");
    output.socialLinks = body.socialLinks
      .map(item => ({ label: String(item?.label || "").slice(0, 40), url: String(item?.url || "").slice(0, 300) }))
      .filter(item => item.label && /^https?:\/\//.test(item.url));
  }
  return output;
}

export async function handleAdminApi(ctx, req, res, url) {
  const { store, config } = ctx;
  const pathname = url.pathname;

  if (pathname === "/api/admin/login" && req.method === "POST") {
    await login(ctx, req, res);
    return true;
  }
  if (pathname === "/api/admin/logout" && req.method === "POST") {
    sendJson(res, 200, { success: true }, { "Set-Cookie": clearSessionCookie(config) });
    return true;
  }
  if (!pathname.startsWith("/api/admin/")) return false;
  if (!guard(ctx, req, res)) return true;

  if (pathname === "/api/admin/me" && req.method === "GET") {
    sendJson(res, 200, { success: true, data: { email: config.adminEmail, mode: store.mode, storage: ctx.storage.mode, pagesSync: Boolean(ctx.pages) } });
    return true;
  }

  if (pathname === "/api/admin/pages-sync" && ctx.pages) {
    if (req.method === "POST") ctx.pages.schedule();
    if (req.method === "GET" || req.method === "POST") {
      sendJson(res, 200, { success: true, data: ctx.pages.status() });
      return true;
    }
  }

  if (pathname === "/api/admin/taxonomy" && req.method === "GET") {
    sendJson(res, 200, { success: true, data: taxonomy() });
    return true;
  }

  if (pathname === "/api/admin/overview" && req.method === "GET") {
    sendJson(res, 200, { success: true, data: await store.overview() });
    return true;
  }

  if (pathname === "/api/admin/content" && req.method === "GET") {
    const items = await store.listContent({
      kind: url.searchParams.get("kind") || undefined,
      status: url.searchParams.get("status") || undefined,
      category: url.searchParams.get("category") || undefined,
      q: url.searchParams.get("q") || undefined,
    });
    sendJson(res, 200, { success: true, data: items, taxonomy: taxonomy() });
    return true;
  }

  if (pathname === "/api/admin/content" && req.method === "POST") {
    const body = await readJson(req, 4 * 1024 * 1024);
    const normalized = normalizeContent(body.kind, body);
    normalized.data = prepareData(body.kind, normalized.data);
    const item = await store.createContent(normalized, config.adminEmail);
    if (item.status === "published") ctx.pages?.schedule();
    sendJson(res, 201, { success: true, data: item });
    return true;
  }

  if (pathname === "/api/admin/content/reorder" && req.method === "POST") {
    const body = await readJson(req, 1024 * 1024);
    if (!CONTENT_KINDS.includes(body.kind) || !Array.isArray(body.ids)) throw new HttpError(400, "排序参数无效。");
    const changed = await store.reorder(body.kind, body.ids.map(String));
    if (changed) ctx.pages?.schedule();
    sendJson(res, 200, { success: true, data: { changed } });
    return true;
  }

  const match = /^\/api\/admin\/content\/([^/]+)(?:\/(publish|unpublish|pin|revisions|preview))?(?:\/([^/]+))?$/.exec(pathname);
  if (!match) {
    sendJson(res, 404, { success: false, error: "接口不存在。" });
    return true;
  }
  const id = decodeURIComponent(match[1]);
  const action = match[2];
  const extra = match[3];
  const kind = url.searchParams.get("kind");
  if (!CONTENT_KINDS.includes(kind)) throw new HttpError(400, "缺少有效的内容类型参数 kind。");

  if (!action && req.method === "GET") {
    const item = await store.getContent(id, { kind });
    if (!item) {
      sendJson(res, 404, { success: false, error: "内容不存在。" });
      return true;
    }
    sendJson(res, 200, { success: true, data: item, taxonomy: taxonomy() });
    return true;
  }

  if (!action && req.method === "PUT") {
    const existing = await store.getContent(id, { kind });
    if (!existing) {
      sendJson(res, 404, { success: false, error: "内容不存在。" });
      return true;
    }
    const body = await readJson(req, 4 * 1024 * 1024);
    const normalized = normalizeContent(existing.kind, body, existing);
    normalized.data = prepareData(existing.kind, normalized.data);
    const item = await store.updateContent(id, normalized, { actor: config.adminEmail, label: body.label || "保存草稿", kind });
    if (item?.status === "published" || existing.status === "published") ctx.pages?.schedule();
    sendJson(res, 200, { success: true, data: item });
    return true;
  }

  if (!action && req.method === "DELETE") {
    const existing = ctx.pages && await store.getContent(id, { kind });
    const removed = await store.deleteContent(id, kind);
    if (removed && existing?.status === "published") ctx.pages.schedule();
    sendJson(res, removed ? 200 : 404, removed ? { success: true } : { success: false, error: "内容不存在。" });
    return true;
  }

  if (action === "publish" && req.method === "POST") {
    const existing = await store.getContent(id, { kind });
    if (!existing) {
      sendJson(res, 404, { success: false, error: "内容不存在。" });
      return true;
    }
    const normalized = normalizeContent(existing.kind, { data: existing.data, status: "published", pinned: existing.pinned, sortOrder: existing.sortOrder }, existing);
    normalized.data = prepareData(existing.kind, normalized.data);
    const item = await store.updateContent(id, normalized, { actor: config.adminEmail, label: "发布", kind });
    if (item) ctx.pages?.schedule();
    sendJson(res, 200, { success: true, data: item });
    return true;
  }

  if (action === "unpublish" && req.method === "POST") {
    const existing = await store.getContent(id, { kind });
    if (!existing) {
      sendJson(res, 404, { success: false, error: "内容不存在。" });
      return true;
    }
    const normalized = normalizeContent(existing.kind, { data: existing.data, status: "draft", pinned: existing.pinned, sortOrder: existing.sortOrder }, existing);
    const item = await store.updateContent(id, normalized, { actor: config.adminEmail, label: "下架", kind });
    if (item) ctx.pages?.schedule();
    sendJson(res, 200, { success: true, data: item });
    return true;
  }

  if (action === "pin" && req.method === "POST") {
    const body = await readJson(req, 4096);
    const item = await store.setPinned(id, Boolean(body.pinned), config.adminEmail, kind);
    if (item?.status === "published") ctx.pages?.schedule();
    sendJson(res, item ? 200 : 404, item ? { success: true, data: item } : { success: false, error: "内容不存在。" });
    return true;
  }

  if (action === "revisions" && req.method === "GET" && !extra) {
    sendJson(res, 200, { success: true, data: await store.listRevisions(id, kind) });
    return true;
  }

  if (action === "revisions" && req.method === "POST" && extra === "restore") {
    const body = await readJson(req, 4096);
    const item = await store.restoreRevision(id, String(body.revisionId || ""), config.adminEmail, kind);
    if (item?.status === "published") ctx.pages?.schedule();
    sendJson(res, item ? 200 : 404, item ? { success: true, data: item } : { success: false, error: "历史版本不存在。" });
    return true;
  }

  if (action === "preview" && req.method === "POST") {
    const existing = await store.getContent(id, { kind });
    if (!existing) {
      sendJson(res, 404, { success: false, error: "内容不存在。" });
      return true;
    }
    const token = previewToken(config.sessionSecret, `${kind}:${id}`);
    sendJson(res, 200, { success: true, data: { url: `/api/preview/${kind}/${encodeURIComponent(id)}?token=${token}` } });
    return true;
  }

  sendJson(res, 405, { success: false, error: "请求方法不被允许。" });
  return true;
}

export async function handleProfileApi(ctx, req, res, url) {
  if (url.pathname !== "/api/admin/profile") return false;
  if (!guard(ctx, req, res)) return true;
  if (req.method === "GET") {
    sendJson(res, 200, { success: true, data: await ctx.store.getProfile() });
    return true;
  }
  if (req.method === "PUT") {
    const body = await readJson(req, 1024 * 1024);
    if (!body || typeof body !== "object" || Array.isArray(body)) throw new HttpError(400, "简历数据格式无效。");
    const profile = await ctx.store.setProfile(body);
    ctx.pages?.schedule();
    sendJson(res, 200, { success: true, data: profile });
    return true;
  }
  sendJson(res, 405, { success: false, error: "请求方法不被允许。" });
  return true;
}

export async function handleSettingsApi(ctx, req, res, url) {
  if (url.pathname !== "/api/admin/settings") return false;
  if (!guard(ctx, req, res)) return true;
  if (req.method === "GET") {
    sendJson(res, 200, { success: true, data: await ctx.store.getSettings() });
    return true;
  }
  if (req.method === "PUT") {
    const body = await readJson(req, 64 * 1024);
    const settings = await ctx.store.setSettings(settingsFrom(body));
    sendJson(res, 200, { success: true, data: settings });
    return true;
  }
  sendJson(res, 405, { success: false, error: "请求方法不被允许。" });
  return true;
}
