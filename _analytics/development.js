import { categories, statuses } from "../game-development-taxonomy.js";

const fields = {
  title: 90, summary: 360, stack: 240, codeLabel: 80, code: 12000,
  workflow: 5000, aiUsage: 5000, retrospective: 5000,
};
const mediaFields = ["cover", "video", "architecture", "prototype"];

function mediaUrl(value, site) {
  if (typeof value !== "string" || value.length > 1024) throw new Error("媒体链接无效。");
  if (!value.trim()) return "";
  const input = value.trim();
  const relative = input.startsWith("/") && !input.startsWith("//");
  if (/\s|\\/.test(input) || (!relative && !input.startsWith("https://"))) {
    throw new Error("请使用以 / 开头的站内路径或 HTTPS 链接。");
  }
  let parsed;
  try { parsed = new URL(input, site); } catch { throw new Error("媒体链接无效。"); }
  if (parsed.username || parsed.password || (relative && parsed.origin !== site)) throw new Error("媒体链接无效。");
  return relative ? parsed.pathname + parsed.search + parsed.hash : parsed.href;
}

function normalize(data, site) {
  if (!data || !Object.hasOwn(categories, data.category) || !Object.hasOwn(statuses, data.status)) {
    throw new Error("请选择有效的分类和开发状态。");
  }
  const project = { category: data.category, status: data.status };
  for (const [name, limit] of Object.entries(fields)) {
    const value = data[name] ?? "";
    if (typeof value !== "string" || value.length > limit) throw new Error("有字段超出长度限制。");
    project[name] = name === "code" && value.trim() ? value : value.trim();
  }
  if (!project.title || !project.summary) throw new Error("请填写项目标题和简介。");
  for (const name of mediaFields) project[name] = mediaUrl(data[name] ?? "", site);
  const screenshots = data.screenshots ?? [];
  if (!Array.isArray(screenshots) || screenshots.length > 12) throw new Error("最多添加 12 张工程截图。");
  project.screenshots = screenshots.map(image => {
    if (!image || typeof image.caption !== "string" || image.caption.length > 140) throw new Error("截图说明最多 140 字。");
    const url = mediaUrl(image.url, site);
    if (!url) throw new Error("请填写截图链接。");
    return { url, caption: image.caption.trim() };
  });
  return project;
}

export async function publicDevelopment(request, env, json, id) {
  const origin = request.headers.get("Origin");
  if (origin && origin !== env.SITE_ORIGIN) return json({ error: "Forbidden" }, 403);
  const headers = {
    "Access-Control-Allow-Origin": env.SITE_ORIGIN, Vary: "Origin",
    "X-Content-Type-Options": "nosniff",
  };
  if (request.method !== "GET") return json({ error: "Method not allowed" }, 405, headers);
  if (id) {
    const row = await env.DB.prepare("SELECT published, published_at FROM development_projects WHERE id=? AND published IS NOT NULL").bind(id).first();
    return row ? json({ id, ...JSON.parse(row.published), publishedAt: row.published_at }, 200, headers) :
      json({ error: "未找到该项目。" }, 404, headers);
  }
  const { results } = await env.DB.prepare(`
    SELECT id, json_extract(published, '$.title') AS title, json_extract(published, '$.summary') AS summary,
      json_extract(published, '$.category') AS category, json_extract(published, '$.status') AS status,
      json_extract(published, '$.cover') AS cover
    FROM development_projects WHERE published IS NOT NULL ORDER BY published_at DESC, id`).all();
  return json({ projects: results }, 200, headers);
}

export async function adminDevelopment(request, env, json, body, id) {
  const notFound = () => json({ error: "项目不存在。" }, 404);
  if (request.method === "GET" && !id) {
    const { results } = await env.DB.prepare(`
      SELECT id, revision, draft<>COALESCE(published, '') AS changes, published IS NOT NULL AS isPublished,
        json_extract(draft, '$.title') AS title, json_extract(draft, '$.category') AS category,
        json_extract(draft, '$.status') AS status
      FROM development_projects ORDER BY updated_at DESC, id`).all();
    return json({ projects: results, categories, statuses, site: env.SITE_ORIGIN });
  }
  if (request.method === "GET" && id) {
    const row = await env.DB.prepare("SELECT draft, revision FROM development_projects WHERE id=?").bind(id).first();
    return row ? json({ id, revision: row.revision, ...JSON.parse(row.draft) }) : notFound();
  }
  if ((request.method === "POST" && id) || (!id && request.method !== "POST") ||
    !["POST", "PUT", "PATCH", "DELETE"].includes(request.method)) {
    return json({ error: "Method not allowed" }, 405);
  }

  const data = await body(request, 160000);
  const now = Date.now();
  if (request.method === "POST" || request.method === "PUT") {
    let draft;
    try { draft = JSON.stringify(normalize(data, env.SITE_ORIGIN)); }
    catch (error) { return json({ error: error.message }, 400); }
    if (request.method === "POST") {
      const newId = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO development_projects (id,draft,updated_at) VALUES (?,?,?)").bind(newId, draft, now).run();
      return json({ id: newId, revision: 1 }, 201);
    }
    const publish = data.publish === true ? 1 : 0;
    return finish(await env.DB.prepare(`
      UPDATE development_projects SET draft=?, published=CASE WHEN ? THEN ? ELSE published END,
        published_at=CASE WHEN ? THEN ? ELSE published_at END, revision=revision+1, updated_at=?
      WHERE id=? AND revision=?`
    ).bind(draft, publish, draft, publish, now, now, id, Number.isInteger(data.revision) ? data.revision : -1).run());
  }
  if (!Number.isInteger(data?.revision)) return json({ error: "请重新载入项目。" }, 400);
  if (request.method === "DELETE") {
    return finish(await env.DB.prepare("DELETE FROM development_projects WHERE id=? AND revision=?").bind(id, data.revision).run());
  }
  if (typeof data.publish !== "boolean") return json({ error: "无效的发布操作。" }, 400);
  const record = await env.DB.prepare(`
    UPDATE development_projects SET published=CASE WHEN ? THEN draft ELSE NULL END,
      published_at=CASE WHEN ? THEN ? ELSE NULL END, updated_at=?, revision=revision+1 WHERE id=? AND revision=?`
  ).bind(Number(data.publish), Number(data.publish), now, now, id, data.revision).run();
  return finish(record);

  async function finish(result) {
    if (result.meta.changes) return json({ id, revision: data.revision + 1 });
    const row = await env.DB.prepare("SELECT id FROM development_projects WHERE id=?").bind(id).first();
    return row ? json({ error: "该项目已在别处更新。请刷新列表后重试。" }, 409) : notFound();
  }
}
