import { createStore } from "./store/index.mjs";
import { createStorage } from "./storage/index.mjs";
import { handlePublicApi } from "./public-api.mjs";
import { handleAdminApi, handleProfileApi, handleSettingsApi } from "./admin-api.mjs";
import { handleMediaApi } from "./media-api.mjs";
import { handleGameApi } from "./game-api.mjs";
import { handlePreview } from "./preview.mjs";
import { createPagesPublisher } from "./pages-publish.mjs";
import { sendJson, serveStatic, HttpError } from "./http.mjs";

export async function createApp(config) {
  const store = await createStore(config);
  const storage = createStorage(config);
  const pages = createPagesPublisher(config, store);
  const ctx = { config, store, storage, pages };
  pages?.schedule();

  const handler = async (req, res) => {
    try {
      if (pages && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(req.headers.host || "")) {
        sendJson(res, 403, { success: false, error: "启用 GitHub Pages 同步时，CMS 仅接受本机访问。" });
        return;
      }
      const url = new URL(req.url || "/", "http://localhost");
      if (url.pathname.startsWith("/api/")) {
        if (await handlePreview(ctx, req, res, url)) return;
        if (await handleMediaApi(ctx, req, res, url)) return;
        if (await handleGameApi(ctx, req, res, url)) return;
        if (await handleProfileApi(ctx, req, res, url)) return;
        if (await handleSettingsApi(ctx, req, res, url)) return;
        if (await handlePublicApi(ctx, req, res, url)) return;
        if (await handleAdminApi(ctx, req, res, url)) return;
        sendJson(res, 404, { success: false, error: "接口不存在。" });
        return;
      }
      await serveStatic(req, res, url, config.root);
    } catch (error) {
      const status = error instanceof HttpError || error.status ? error.status || 400 : 500;
      if (status >= 500) console.error("[cms]", error);
      if (!res.headersSent) {
        sendJson(res, status, { success: false, error: status >= 500 ? "服务器内部错误。" : error.message });
      } else {
        res.end();
      }
    }
  };

  return { ctx, handler };
}
