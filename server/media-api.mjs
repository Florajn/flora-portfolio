import crypto from "node:crypto";
import { readBuffer, readJson, sendJson, HttpError } from "./http.mjs";
import { readSession } from "./auth.mjs";
import { originAllowed } from "./http.mjs";

function authorized(ctx, req, res) {
  if (!readSession(req, ctx.config)) {
    sendJson(res, 401, { success: false, error: "未登录或会话已过期。" });
    return false;
  }
  if (!["GET", "HEAD", "OPTIONS"].includes(req.method) && !originAllowed(req, ctx.config.siteUrl)) {
    sendJson(res, 403, { success: false, error: "跨站请求被拒绝。" });
    return false;
  }
  return true;
}

export async function handleMediaApi(ctx, req, res, url) {
  const pathname = url.pathname;
  if (!pathname.startsWith("/api/admin/media")) return false;
  if (!authorized(ctx, req, res)) return true;
  const { store, storage, config } = ctx;

  if (pathname === "/api/admin/media" && req.method === "GET") {
    const items = await store.listMedia({
      q: url.searchParams.get("q") || undefined,
      folder: url.searchParams.get("folder") || undefined,
    });
    sendJson(res, 200, {
      success: true,
      data: items,
      config: { mode: storage.mode, threshold: config.multipartThreshold, partSize: config.multipartPartSize, maxUploadBytes: config.maxUploadBytes },
    });
    return true;
  }

  if (pathname === "/api/admin/media/init" && req.method === "POST") {
    const body = await readJson(req, 8192);
    const name = String(body.name || "").trim();
    const size = Number(body.size);
    if (!name) throw new HttpError(400, "缺少文件名。");
    if (!Number.isFinite(size) || size <= 0) throw new HttpError(400, "文件大小无效。");
    if (size > config.maxUploadBytes) {
      throw new HttpError(413, `文件超过上限 ${Math.round(config.maxUploadBytes / 1024 / 1024)}MB。`);
    }
    const plan = await storage.beginUpload({
      name,
      size,
      mime: String(body.mime || ""),
      hidden: Boolean(body.hidden),
      prefix: typeof body.prefix === "string" && /^[\w-]{1,24}$/.test(body.prefix) ? body.prefix : "cms",
    });
    sendJson(res, 200, { success: true, data: plan });
    return true;
  }

  const uploadMatch = /^\/api\/admin\/media\/uploads\/([^/]+)(?:\/parts\/(\d+))?$/.exec(pathname);
  if (uploadMatch) {
    const uploadId = uploadMatch[1];
    const partNumber = uploadMatch[2];
    if (req.method === "PUT" && storage.mode === "local") {
      const limit = partNumber ? config.multipartPartSize + 1024 * 1024 : config.multipartThreshold + 1024 * 1024;
      const buffer = await readBuffer(req, limit);
      if (partNumber) await storage.writePart(uploadId, Number(partNumber), buffer);
      else await storage.writeSingle(uploadId, buffer);
      sendJson(res, 200, { success: true, data: { received: buffer.length } });
      return true;
    }
    if (req.method === "DELETE") {
      await storage.abortUpload(uploadId);
      sendJson(res, 200, { success: true });
      return true;
    }
    if (req.method === "POST" && pathname.endsWith("/complete")) {
      // 通过下方 complete 路由处理
    }
    sendJson(res, 405, { success: false, error: "该上传方式不可用。" });
    return true;
  }

  const completeMatch = /^\/api\/admin\/media\/uploads\/([^/]+)\/complete$/.exec(pathname);
  if (completeMatch && req.method === "POST") {
    const body = await readJson(req, 256 * 1024);
    const uploadId = completeMatch[1];
    const result = await storage.completeUpload(uploadId, body.parts || []);
    const asset = {
      id: crypto.randomUUID(),
      name: result.name || "未命名素材",
      objectKey: result.key,
      url: result.url,
      thumbUrl: "",
      size: result.size,
      mime: result.mime || "",
      folder: result.folder || "cms",
      managed: true,
      hidden: Boolean(result.hidden),
      createdAt: new Date().toISOString(),
      updatedAt: null,
    };
    const saved = await store.addMedia(asset);
    sendJson(res, 201, { success: true, data: saved });
    return true;
  }

  const mediaMatch = /^\/api\/admin\/media\/([^/]+)$/.exec(pathname);
  if (mediaMatch && mediaMatch[1] !== "init") {
    const id = decodeURIComponent(mediaMatch[1]);
    if (req.method === "PATCH") {
      const body = await readJson(req, 8192);
      const item = await store.updateMedia(id, {
        name: body.name,
        thumbUrl: body.thumbUrl,
        folder: body.folder,
      });
      sendJson(res, item ? 200 : 404, item ? { success: true, data: item } : { success: false, error: "素材不存在。" });
      return true;
    }
    if (req.method === "DELETE") {
      const item = await store.deleteMedia(id);
      if (item) {
        try {
          await storage.deleteObject(item.objectKey);
        } catch (error) {
          console.error("删除素材对象失败:", error.message);
        }
      }
      sendJson(res, item ? 200 : 404, item ? { success: true } : { success: false, error: "素材不存在。" });
      return true;
    }
  }

  sendJson(res, 404, { success: false, error: "素材接口不存在。" });
  return true;
}
