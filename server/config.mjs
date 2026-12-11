import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function loadDotEnv(file) {
  if (!fs.existsSync(file)) return;
  const text = fs.readFileSync(file, "utf8");
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith("#")) continue;
    const index = line.indexOf("=");
    if (index < 1) continue;
    const key = line.slice(0, index).trim();
    let value = line.slice(index + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = value;
  }
}

loadDotEnv(path.join(ROOT, ".env"));

const int = (value, fallback) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
};

export function getConfig(env = process.env) {
  const dataMode = String(env.DATA_MODE || "local").toLowerCase() === "supabase" ? "supabase" : "local";
  const dataDir = path.resolve(ROOT, env.DATA_DIR || ".data");
  const siteUrl = (env.SITE_URL || "http://localhost:" + int(env.PORT, 4173)).replace(/\/$/, "");
  const warnings = [];

  let sessionSecret = env.SESSION_SECRET || "";
  if (sessionSecret && sessionSecret.length < 32) {
    throw new Error("SESSION_SECRET 长度必须不少于 32 个字符。");
  }
  if (!sessionSecret) {
    if (env.VERCEL || env.NODE_ENV === "production" || dataMode === "supabase") {
      throw new Error("缺少 SESSION_SECRET。生产环境必须显式配置至少 32 字符的随机密钥。");
    }
    const secretFile = path.join(dataDir, "session-secret");
    fs.mkdirSync(dataDir, { recursive: true });
    if (fs.existsSync(secretFile)) {
      sessionSecret = fs.readFileSync(secretFile, "utf8").trim();
    } else {
      sessionSecret = crypto.randomBytes(32).toString("hex");
      fs.writeFileSync(secretFile, sessionSecret + "\n", { mode: 0o600 });
      warnings.push("未配置 SESSION_SECRET，已生成本地开发密钥 " + secretFile);
    }
  }

  const r2 = {
    accountId: env.R2_ACCOUNT_ID || "",
    accessKeyId: env.R2_ACCESS_KEY_ID || "",
    secretAccessKey: env.R2_SECRET_ACCESS_KEY || "",
    bucket: env.R2_BUCKET || "",
    publicBase: (env.R2_PUBLIC_BASE || "").replace(/\/$/, ""),
  };
  const r2Enabled = Boolean(r2.accountId && r2.accessKeyId && r2.secretAccessKey && r2.bucket && r2.publicBase);

  const supabase = {
    url: (env.SUPABASE_URL || "").replace(/\/$/, ""),
    serviceKey: env.SUPABASE_SERVICE_ROLE_KEY || "",
    anonKey: env.SUPABASE_ANON_KEY || "",
  };

  if (dataMode === "supabase" && (!supabase.url || !supabase.serviceKey)) {
    throw new Error("DATA_MODE=supabase 需要配置 SUPABASE_URL 与 SUPABASE_SERVICE_ROLE_KEY。");
  }

  if (!r2Enabled) {
    warnings.push("未配置 R2，素材将保存到本地 uploads/cms（生产环境请配置 Cloudflare R2）。");
  }
  if (env.VERCEL && dataMode === "local") {
    warnings.push("检测到 Vercel 环境但 DATA_MODE=local：函数文件系统是临时的，内容会在实例回收后丢失。生产环境请使用 DATA_MODE=supabase 与 R2。");
  }

  return Object.freeze({
    root: ROOT,
    dataMode,
    pagesPublishBranch: (env.PAGES_PUBLISH_BRANCH || "").trim(),
    dataDir,
    gamesDir: path.resolve(ROOT, env.GAMES_DIR || "games"),
    maxGameUploadBytes: int(env.MAX_GAME_UPLOAD_MB, 1024) * 1024 * 1024,
    maxGameUncompressedBytes: int(env.MAX_GAME_UNCOMPRESSED_MB, 4096) * 1024 * 1024,
    siteUrl,
    port: int(env.PORT, 4173),
    sessionSecret,
    sessionTtlSeconds: int(env.SESSION_TTL_HOURS, 8) * 3600,
    adminEmail: (env.ADMIN_EMAIL || "admin@flora.local").toLowerCase(),
    adminPasswordHash: env.ADMIN_PASSWORD_HASH || "",
    supabase,
    r2,
    r2Enabled,
    multipartThreshold: int(env.MULTIPART_THRESHOLD_MB, 200) * 1024 * 1024,
    multipartPartSize: int(env.MULTIPART_PART_MB, 8) * 1024 * 1024,
    maxUploadBytes: int(env.MAX_UPLOAD_MB, 2048) * 1024 * 1024,
    cookieSecure: String(env.COOKIE_SECURE || "").toLowerCase() === "true" || siteUrl.startsWith("https://"),
    warnings,
  });
}

export const config = getConfig();
