import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { originAllowed, readJson, sendJson, HttpError } from "./http.mjs";
import { readSession as readAuthSession } from "./auth.mjs";
import { extractUnityBuild, directoryStats, ZipError } from "./zip.mjs";

const BUILD_ID = /^[a-z0-9-]{4,64}$/;
const META_FILE = "flora-game.json";

function authorized(ctx, req, res) {
  if (!readAuthSession(req, ctx.config)) {
    sendJson(res, 401, { success: false, error: "未登录或会话已过期。" });
    return false;
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !originAllowed(req, ctx.config.siteUrl)) {
    sendJson(res, 403, { success: false, error: "跨站请求被拒绝。" });
    return false;
  }
  return true;
}

function slugFromName(name) {
  const base = String(name || "unity")
    .replace(/\.zip$/i, "")
    .normalize("NFKD")
    .replace(/[^\w-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 32);
  return (base || "unity").replace(/^-+/, "");
}

function readMeta(directory) {
  try {
    return JSON.parse(fs.readFileSync(path.join(directory, META_FILE), "utf8"));
  } catch {
    return null;
  }
}

function removeDirectory(directory) {
  fs.rmSync(directory, { recursive: true, force: true });
}

export async function handleGameApi(ctx, req, res, url) {
  const pathname = url.pathname;
  if (!pathname.startsWith("/api/admin/games")) return false;
  if (!authorized(ctx, req, res)) return true;
  const { store, storage, config } = ctx;
  const gamesDir = config.gamesDir;
  fs.mkdirSync(gamesDir, { recursive: true });

  if (req.method === "GET" && pathname === "/api/admin/games") {
    const builds = [];
    for (const entry of fs.readdirSync(gamesDir, { withFileTypes: true })) {
      if (!entry.isDirectory() || !BUILD_ID.test(entry.name)) continue;
      const meta = readMeta(path.join(gamesDir, entry.name));
      if (!meta) continue;
      builds.push({
        buildId: entry.name,
        baseUrl: "/games/" + entry.name + "/",
        playUrl: "/games/" + entry.name + "/index.html",
        ...meta,
      });
    }
    builds.sort((a, b) => String(b.uploadedAt || "").localeCompare(String(a.uploadedAt || "")));
    sendJson(res, 200, { success: true, data: builds, limits: { maxUploadBytes: config.maxGameUploadBytes } });
    return true;
  }

  if (req.method === "POST" && pathname === "/api/admin/games/import") {
    const body = await readJson(req, 16 * 1024);
    const asset = body.assetId ? await store.getMedia(String(body.assetId)) : null;
    if (!asset) throw new HttpError(404, "找不到已上传的 ZIP 文件。");
    if (!/\.zip$/i.test(asset.name || "")) throw new HttpError(400, "只能导入 ZIP 压缩包。");
    if (Number(asset.size) > config.maxGameUploadBytes) {
      throw new HttpError(413, `压缩包超过 ${Math.round(config.maxGameUploadBytes / 1024 / 1024)}MB 上限。`);
    }

    const stamp = Date.now().toString(36);
    const token = crypto.randomBytes(4).toString("hex");
    const buildId = `${slugFromName(asset.name)}-${stamp}-${token}`.slice(0, 64);
    if (!BUILD_ID.test(buildId)) throw new HttpError(400, "无法生成有效的构建目录名。");

    const tmpDir = path.join(config.dataDir, "tmp-games");
    fs.mkdirSync(tmpDir, { recursive: true });
    const zipFile = path.join(tmpDir, buildId + ".zip");
    const staging = path.join(gamesDir, ".staging-" + buildId);
    const finalDir = path.join(gamesDir, buildId);

    try {
      await storage.copyObjectTo(asset.objectKey, zipFile);
      const result = await extractUnityBuild(zipFile, staging, { maxTotalBytes: config.maxGameUncompressedBytes });
      const stats = directoryStats(staging);
      const meta = {
        buildId,
        name: String(asset.name || "").replace(/\.zip$/i, ""),
        zipName: asset.name,
        zipSize: Number(asset.size) || 0,
        entry: result.entry,
        fileCount: stats.files,
        bytes: stats.bytes,
        uploadedAt: new Date().toISOString(),
      };
      fs.writeFileSync(path.join(staging, META_FILE), JSON.stringify(meta, null, 2) + "\n");
      fs.renameSync(staging, finalDir);

      await Promise.resolve(store.deleteMedia(asset.id)).catch(() => {});
      await storage.deleteObject(asset.objectKey).catch(() => {});

      sendJson(res, 201, {
        success: true,
        data: {
          buildId,
          baseUrl: "/games/" + buildId + "/",
          playUrl: "/games/" + buildId + "/index.html",
          ...meta,
        },
      });
      return true;
    } catch (error) {
      removeDirectory(staging);
      if (error instanceof ZipError) throw new HttpError(400, error.message);
      if (error?.code === "ENOENT") throw new HttpError(404, "ZIP 文件已失效，请重新上传。");
      throw error;
    } finally {
      fs.rmSync(zipFile, { force: true });
    }
  }

  const match = /^\/api\/admin\/games\/([a-z0-9-]{4,64})$/.exec(pathname);
  if (match && req.method === "DELETE") {
    const target = path.join(gamesDir, match[1]);
    if (!fs.existsSync(target)) {
      sendJson(res, 404, { success: false, error: "构建不存在。" });
      return true;
    }
    removeDirectory(target);
    sendJson(res, 200, { success: true });
    return true;
  }

  sendJson(res, 404, { success: false, error: "游戏管理接口不存在。" });
  return true;
}
