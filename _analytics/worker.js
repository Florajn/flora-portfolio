import { report } from "./report.js";
import { adminHashIterations, adminHashVersion } from "./admin-hash.mjs";
import { adminDevelopment, publicDevelopment } from "./development.js";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const pagePath = /^\/(home|projects|teardown|resume|lab|development|project\/\d{1,9}|design\/\d{1,9}|(?:lab|development)\/[a-z0-9-]{1,60})$/;
const developmentPath = /^\/(public\/development|api\/development)(?:\/([0-9a-f-]{36}))?$/i;
const bot = /bot|crawler|spider|preview|headless|slurp|curl|wget|facebookexternalhit|telegrambot|googleinspection|lighthouse/i;
const names = new Set([
  "pageview", "page_time", "arcade_interaction", "project_click", "video_play", "video_complete",
  "original_read", "breakdown_read", "research_read", "lab_start", "lab_complete", "tech_view",
  "resume_open", "resume_download", "document_read",
]);
const sourceCodes = new Set(["boss", "linkedin", "liepin", "lagou", "zhaopin", "job51", "indeed", "email", "website", "other"]);
const encoder = new TextEncoder();
const json = (body, status = 200, headers = {}) => Response.json(body, {
  status, headers: { "Cache-Control": "no-store", ...headers },
});

async function signature(secret, value) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return hex(new Uint8Array(await crypto.subtle.sign("HMAC", key, encoder.encode(value))));
}
const hex = bytes => Array.from(bytes, x => x.toString(16).padStart(2, "0")).join("");
function equal(a, b) {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return result === 0;
}

async function isAdmin(request, env) {
  if (!env.SESSION_SECRET || env.SESSION_SECRET.length < 32) return false;
  const match = request.headers.get("Cookie")?.match(/(?:^|; *)flora_admin=(\d{13}\.[0-9a-f-]+)\.([0-9a-f]{64})(?:;|$)/);
  return Boolean(match && Number(match[1].split(".")[0]) > Date.now() &&
    equal(match[2], await signature(env.SESSION_SECRET, match[1])));
}

function sessionCookie(request, value, age) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `flora_admin=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${age}${secure}`;
}

async function body(request, size) {
  if (Number(request.headers.get("Content-Length")) > size) throw new Error("Body too large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");
  const decoder = new TextDecoder();
  let bytes = 0, text = "";
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > size) {
      await reader.cancel();
      throw new Error("Body too large");
    }
    text += decoder.decode(value, { stream: true });
  }
  return JSON.parse(text + decoder.decode());
}

async function login(request, env) {
  const configured = env.ADMIN_PASSWORD_HASH?.match(/^([^:]+):([0-9a-f]{32}):([0-9a-f]{64})$/);
  if (configured?.[1] !== adminHashVersion || !env.SESSION_SECRET || env.SESSION_SECRET.length < 32) {
    return json({ error: "管理员尚未配置。" }, 503);
  }
  const now = Date.now();
  const window = Math.floor(now / 900000);
  const ip = request.headers.get("CF-Connecting-IP") || "local";
  const bucket = await signature(env.SESSION_SECRET, `login:${window}:${ip}`);
  const count = await env.DB.prepare(
    "INSERT INTO login_attempts VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET attempts=attempts+1 RETURNING attempts"
  ).bind(bucket, (window + 1) * 900000).first();
  await env.DB.prepare("DELETE FROM login_attempts WHERE expires_at <= ?").bind(now).run();
  if (count.attempts > 5) return json({ error: "尝试次数过多，请稍后再试。" }, 429);
  const password = (await body(request, 2048))?.password;
  if (typeof password !== "string" || password.length > 256) return json({ error: "登录失败。" }, 401);
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const salt = Uint8Array.from(configured[2].match(/../g), byte => parseInt(byte, 16));
  const hash = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: adminHashIterations, hash: "SHA-256" }, key, 256);
  if (!equal(hex(new Uint8Array(hash)), configured[3])) return json({ error: "登录失败。" }, 401);
  await env.DB.prepare("DELETE FROM login_attempts WHERE bucket = ?").bind(bucket).run();
  const value = (now + 8 * 3600000) + "." + crypto.randomUUID();
  return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(request, value + "." + await signature(env.SESSION_SECRET, value), 28800) });
}

async function collect(request, env) {
  const origin = request.headers.get("Origin");
  if (origin !== env.SITE_ORIGIN) return json({ error: "Forbidden" }, 403);
  const headers = {
    "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type", Vary: "Origin", "Cache-Control": "no-store",
  };
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405, headers);
  const ua = request.headers.get("User-Agent") || "";
  if (!ua || bot.test(ua) || request.headers.get("Sec-GPC") === "1" || request.headers.get("DNT") === "1") {
    return new Response(null, { status: 204, headers });
  }
  let data;
  try { data = await body(request, 8192); } catch { return json({ error: "Invalid payload" }, 400, headers); }
  if (!data || !uuid.test(data.visitor) || !uuid.test(data.session) || !Array.isArray(data.events) ||
    data.events.length < 1 || data.events.length > 16) return json({ error: "Invalid payload" }, 400, headers);
  const source = typeof data.source === "string" && /^[a-z0-9.-]{1,100}\.[a-z]{2,24}$/i.test(data.source) ? data.source.toLowerCase() : "";
  const device = /ipad|tablet|android(?!.*mobile)/i.test(ua) ? "tablet" : /mobile|iphone|android/i.test(ua) ? "mobile" : "desktop";
  const campaign = uuid.test(data.campaign) ? data.campaign : null;
  const utmSource = sourceCodes.has(data.utmSource) ? data.utmSource : "";
  const utmMedium = data.utmMedium === "job_application" ? data.utmMedium : "";
  const utmCampaign = data.utmCampaign === "flora_portfolio" ? data.utmCampaign : "";
  const now = Date.now();
  const existing = await env.DB.prepare(
    "SELECT COUNT(*) AS n FROM events WHERE session=? AND recorded_at>=?"
  ).bind(data.session, now - 60000).first();
  if (existing.n + data.events.length > 100) return json({ error: "Too many events" }, 429, headers);
  const statements = [];
  for (const event of data.events) {
    if (!event || !uuid.test(event.id) || !names.has(event.name) || !pagePath.test(event.page) ||
      !Number.isInteger(event.sequence) || event.sequence < 1 || event.sequence > 1000000) continue;
    const subject = typeof event.subject === "string" && /^[a-z0-9_/-]{1,70}$/i.test(event.subject) ? event.subject : "";
    const seconds = event.name === "page_time" && Number.isInteger(event.seconds) ? Math.min(20, Math.max(0, event.seconds)) : 0;
    if (event.name === "page_time" && seconds === 0) continue;
    statements.push(env.DB.prepare(
      "INSERT OR IGNORE INTO events VALUES (?,?,?,?,?,?,?,?,?,(SELECT id FROM campaigns WHERE id=?),?,?,?,?,?)"
    ).bind(event.id, data.visitor, data.session, event.page, event.name, subject, seconds, source, device, campaign,
      utmSource, utmMedium, utmCampaign, event.sequence, now));
  }
  if (statements.length) await env.DB.batch(statements);
  return new Response(null, { status: 204, headers });
}

async function campaignApi(request, env, path) {
  if (request.method === "GET" && path === "/api/campaigns") {
    const { results } = await env.DB.prepare("SELECT * FROM campaigns ORDER BY applied_on DESC, id").all();
    return json({ campaigns: results, site: env.SITE_ORIGIN });
  }
  if (request.method === "POST" && path === "/api/campaigns") {
    const data = (await body(request, 4096)) || {};
    const fields = [data.company, data.platform, data.role].map(value => typeof value === "string" ? value.trim() : "");
    if (fields.some(value => !value || value.length > 100) || !/^\d{4}-\d{2}-\d{2}$/.test(data.appliedOn) ||
      !Number.isFinite(Date.parse(data.appliedOn)) || new Date(data.appliedOn).toISOString().slice(0, 10) !== data.appliedOn) {
      return json({ error: "请填写公司、平台、岗位和有效日期。" }, 400);
    }
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO campaigns (id,company,platform,role,applied_on) VALUES (?,?,?,?,?)")
      .bind(id, ...fields, data.appliedOn).run();
    return json({ id }, 201);
  }
  const id = path.split("/").at(-1);
  if (request.method === "PATCH" && uuid.test(id)) {
    const stage = (await body(request, 1024))?.stage;
    if (!Number.isInteger(stage) || stage < 0 || stage > 4) return json({ error: "无效状态。" }, 400);
    const result = await env.DB.prepare("UPDATE campaigns SET stage=?, highest_stage=MAX(highest_stage,?) WHERE id=?")
      .bind(stage, stage, id).run();
    return result.meta.changes ? json({ ok: true }) : json({ error: "记录不存在。" }, 404);
  }
  return json({ error: "Not found" }, 404);
}

async function asset(request, env, path) {
  const response = await env.ASSETS.fetch(new URL(path, request.url));
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "no-store");
  headers.set("Content-Security-Policy", "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set("Referrer-Policy", "no-referrer");
  return new Response(response.body, { status: response.status, headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path === "/collect") return await collect(request, env);
      const development = path.match(developmentPath);
      if (development?.[1] === "public/development") return await publicDevelopment(request, env, json, development[2]);
      if (["/ui.css", "/ui.js", "/login.js", "/development-editor.js"].includes(path)) return await asset(request, env, path);
      const authenticated = await isAdmin(request, env);
      if (request.method === "GET" && path === "/admin/development") {
        if (!authenticated) return Response.redirect(new URL("/login?next=development", url), 303);
        return await asset(request, env, "/development-editor.html");
      }
      if (request.method === "GET" && (path === "/" || path === "/admin" || path === "/login")) {
        if (!authenticated && path !== "/login") return Response.redirect(new URL("/login", url), 303);
        if (authenticated && path === "/login") {
          return Response.redirect(new URL(url.searchParams.get("next") === "development" ? "/admin/development" : "/admin", url), 303);
        }
        return await asset(request, env, authenticated ? "/dashboard.html" : "/login.html");
      }
      if (!path.startsWith("/api/")) return json({ error: "Not found" }, 404);
      if (request.method !== "GET" && request.headers.get("Origin") !== url.origin) return json({ error: "Forbidden" }, 403);
      if (path === "/api/login" && request.method === "POST") return await login(request, env);
      if (!authenticated) return json({ error: "请先登录。" }, 401);
      if (development?.[1] === "api/development") return await adminDevelopment(request, env, json, body, development[2]);
      if (path === "/api/logout" && request.method === "POST") {
        return json({ ok: true }, 200, { "Set-Cookie": sessionCookie(request, "", 0) });
      }
      if (path === "/api/report" && request.method === "GET") return json(await report(env.DB, url.searchParams.get("days")));
      if (/^\/api\/campaigns(?:\/[0-9a-f-]+)?$/i.test(path)) return await campaignApi(request, env, path);
      return json({ error: "Not found" }, 404);
    } catch (error) {
      if (error instanceof SyntaxError || error.message === "Body too large" || error.message === "Missing body") {
        return json({ error: "无效请求。" }, 400);
      }
      return json({ error: "服务暂时无法使用。" }, 500);
    }
  },
};
