import { sendJson } from "./http.mjs";

function numericId(id) {
  return /^\d+$/.test(String(id)) ? Number(id) : id;
}

export function projectPayload(item) {
  return {
    ...item.data,
    id: numericId(item.id),
    publishStatus: item.status === "published" ? "published" : "draft",
    pinned: Boolean(item.pinned),
    order: item.sortOrder,
  };
}

export function designPayload(item) {
  return {
    ...item.data,
    id: numericId(item.id),
    status: "published",
    order: item.sortOrder,
    pinned: Boolean(item.pinned),
  };
}

export function publicGame(data) {
  const game = data?.game;
  if (!game || typeof game !== "object") return undefined;
  return {
    enabled: Boolean(game.enabled),
    engine: game.engine || "Unity WebGL",
    unityVersion: game.unityVersion || "",
    tags: game.tags || "",
    buildId: game.buildId || "",
    baseUrl: game.baseUrl || "",
    entry: game.entry || "index.html",
    playUrl: game.playUrl || "",
    volumeInterface: Boolean(game.volumeInterface),
    controls: game.controls || "",
    objective: game.objective || "",
    tech: game.tech || "",
    zipName: game.zipName || "",
    fileCount: game.fileCount || 0,
    bytes: game.bytes || 0,
    uploadedAt: game.uploadedAt || "",
    documents: Array.isArray(game.documents) ? game.documents : [],
  };
}

export function developmentPayload(item) {
  const data = item.data || {};
  return {
    ...data,
    id: item.id,
    title: item.title,
    category: item.category,
    pinned: Boolean(item.pinned),
    order: item.sortOrder,
    publishedAt: item.publishedAt,
    blocks: data.blocks || [],
    links: data.links || [],
    attachments: data.attachments || [],
  };
}

function matchesQuery(data, url, skip = []) {
  for (const [key, value] of url.searchParams) {
    if (!value || skip.includes(key)) continue;
    const actual = data?.[key];
    if (actual === undefined || actual === null || actual === "") continue;
    if (String(actual) !== value) return false;
  }
  return true;
}

export async function handlePublicApi(ctx, req, res, url) {
  const { store } = ctx;
  const pathname = url.pathname;

  if (req.method === "GET" && pathname === "/api/health") {
    sendJson(res, 200, { ok: true, mode: ctx.store.mode, storage: ctx.storage.mode, time: new Date().toISOString() });
    return true;
  }

  if (req.method === "GET" && pathname === "/api/projects") {
    const items = await store.listPublished({ kind: "project" });
    const data = items.filter(item => matchesQuery(item.data, url, ["includeDrafts", "_"])).map(projectPayload);
    sendJson(res, 200, { success: true, data });
    return true;
  }

  const projectMatch = /^\/api\/projects\/([^/]+)$/.exec(pathname);
  if (req.method === "GET" && projectMatch) {
    const item = await store.getContent(decodeURIComponent(projectMatch[1]), { kind: "project", includeAll: false });
    if (!item || item.kind !== "project") {
      sendJson(res, 404, { success: false, error: "未找到该作品。" });
      return true;
    }
    sendJson(res, 200, { success: true, data: projectPayload(item) });
    return true;
  }

  if (req.method === "GET" && pathname === "/api/design-articles") {
    const items = await store.listPublished({ kind: "design" });
    const category = url.searchParams.get("category");
    const tag = url.searchParams.get("tag");
    let data = items;
    if (category) data = data.filter(item => item.category === category);
    if (tag) data = data.filter(item => String(item.data?.tags || "").includes(tag));
    sendJson(res, 200, { success: true, data: data.map(designPayload) });
    return true;
  }

  const designMatch = /^\/api\/design-articles\/([^/]+)$/.exec(pathname);
  if (req.method === "GET" && designMatch) {
    const item = await store.getContent(decodeURIComponent(designMatch[1]), { kind: "design", includeAll: false });
    if (!item || item.kind !== "design") {
      sendJson(res, 404, { success: false, error: "未找到该内容。" });
      return true;
    }
    sendJson(res, 200, { success: true, data: designPayload(item) });
    return true;
  }

  if (req.method === "GET" && pathname === "/api/profile") {
    sendJson(res, 200, { success: true, data: await store.getProfile() });
    return true;
  }

  if (req.method === "GET" && pathname === "/api/public/development") {
    const items = await store.listPublished({ kind: "development" });
    const data = items.map(item => ({
      id: item.id,
      title: item.title,
      summary: item.data?.summary || "",
      category: item.category,
      status: item.data?.status || "completed",
      cover: item.data?.cover || "",
      pinned: Boolean(item.pinned),
      projectType: item.data?.projectType || "",
      tags: Array.isArray(item.data?.tags) ? item.data.tags : [],
      game: publicGame(item.data),
    }));
    sendJson(res, 200, { projects: data });
    return true;
  }

  const developmentMatch = /^\/api\/public\/development\/([^/]+)$/.exec(pathname);
  if (req.method === "GET" && developmentMatch) {
    const item = await store.getContent(decodeURIComponent(developmentMatch[1]), { kind: "development", includeAll: false });
    if (!item || item.kind !== "development") {
      sendJson(res, 404, { error: "未找到该项目。" });
      return true;
    }
    sendJson(res, 200, developmentPayload(item));
    return true;
  }

  return false;
}
