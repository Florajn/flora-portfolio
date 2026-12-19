import { test, after } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { getConfig } from "../server/config.mjs";
import { createApp } from "../server/app.mjs";
import { hashPassword } from "../server/auth.mjs";

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "flora-cms-test-"));
const password = "test-password-123";
const passwordHash = await hashPassword(password);

function makeConfig(extra = {}) {
  return getConfig({
    ...process.env,
    DATA_MODE: "local",
    PAGES_PUBLISH_BRANCH: "",
    DATA_DIR: dataDir,
    SESSION_SECRET: "test-secret-0123456789abcdef0123456789abcdef",
    ADMIN_EMAIL: "admin@flora.local",
    ADMIN_PASSWORD_HASH: passwordHash,
    SITE_URL: "http://127.0.0.1:0",
    COOKIE_SECURE: "false",
    MULTIPART_THRESHOLD_MB: "1",
    MULTIPART_PART_MB: "1",
    ...extra,
  });
}

const config = makeConfig();
const { handler } = await createApp(config);
const server = http.createServer(handler);
await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
const base = `http://127.0.0.1:${server.address().port}`;
let cookie = "";

async function request(pathname, { method = "GET", body, headers = {}, raw } = {}) {
  const response = await fetch(base + pathname, {
    method,
    headers: {
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(cookie ? { Cookie: cookie } : {}),
      ...headers,
    },
    body: raw !== undefined ? raw : body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: response.status, json, text, headers: response.headers };
}

after(async () => {
  await new Promise(resolve => server.close(resolve));
  fs.rmSync(dataDir, { recursive: true, force: true });
});

test("未授权访问被服务端拦截", async () => {
  assert.equal((await request("/api/admin/content")).status, 401);
  assert.equal((await request("/api/admin/media")).status, 401);
  assert.equal((await request("/api/admin/overview")).status, 401);
  const wrong = await request("/api/admin/login", { method: "POST", body: { email: "admin@flora.local", password: "wrong-password" } });
  assert.equal(wrong.status, 401);
});

test("管理员登录、会话签名与伪造 Cookie 拒绝", async () => {
  const login = await request("/api/admin/login", { method: "POST", body: { email: "admin@flora.local", password } });
  assert.equal(login.status, 200);
  const setCookie = login.headers.getSetCookie()[0];
  assert.match(setCookie, /HttpOnly/i);
  assert.match(setCookie, /SameSite=Strict/i);
  cookie = setCookie.split(";")[0];

  const me = await request("/api/admin/me");
  assert.equal(me.status, 200);
  assert.equal(me.json.data.email, "admin@flora.local");

  const tampered = cookie.slice(0, -1) + (cookie.endsWith("a") ? "b" : "a");
  const forged = await fetch(base + "/api/admin/me", { headers: { Cookie: tampered } });
  assert.equal(forged.status, 401);
});

test("公开接口返回已发布内容，包括《烽火邮局》", async () => {
  const projects = await request("/api/projects");
  assert.equal(projects.status, 200);
  assert.equal(projects.json.success, true);
  assert.deepEqual(projects.json.data.map(item => item.id).sort(), [1, 2, 3, 4]);
  assert.equal(projects.json.data.find(item => item.id === 2).title, "烽火邮局");
  assert.equal((await request("/api/projects/2")).json.data.title, "烽火邮局");
  assert.equal((await request("/api/projects?includeDrafts=1")).json.data.length, 4);

  const articles = await request("/api/design-articles");
  assert.equal(articles.json.data.length, 8);
  assert.equal((await request("/api/profile")).json.data.name, "傅秀叶");
});

let developmentId = "";

test("新建草稿仅在后台可见，公开接口 404", async () => {
  const created = await request("/api/admin/content", {
    method: "POST",
    body: {
      kind: "development",
      status: "draft",
      data: {
        title: "AI 美术工作流测试项目",
        category: "art-workflow",
        status: "in-progress",
        summary: "验证草稿隔离与发布链路。",
        blocks: [{ type: "paragraph", text: "正文第一段" }],
      },
    },
  });
  assert.equal(created.status, 201);
  developmentId = created.json.data.id;
  assert.match(developmentId, /^[0-9a-f-]{36}$/i);
  assert.ok(created.json.data.data.blocks[0].id, "模块应被规范化并分配 id");

  assert.equal((await request(`/api/public/development/${developmentId}`)).status, 404);
  const list = await request("/api/public/development");
  assert.equal(list.json.projects.length, 0);

  const adminList = await request("/api/admin/content?kind=development");
  assert.ok(adminList.json.data.some(item => item.id === developmentId));
});

test("编辑保存产生历史版本，可恢复；预览令牌有效且防篡改", async () => {
  const update = await request(`/api/admin/content/${developmentId}?kind=development`, {
    method: "PUT",
    body: {
      status: "draft",
      data: {
        title: "AI 美术工作流测试项目",
        category: "art-workflow",
        status: "in-progress",
        summary: "修改后的简介",
        blocks: [
          { type: "heading", text: "工作流拆解", level: 2 },
          { type: "table", headers: ["环节", "工具"], rows: [["建模", "Blender"]], },
        ],
      },
    },
  });
  assert.equal(update.status, 200);
  assert.equal(update.json.data.revision, 2);

  const revisions = await request(`/api/admin/content/${developmentId}/revisions?kind=development`);
  assert.ok(revisions.json.data.length >= 1);

  const preview = await request(`/api/admin/content/${developmentId}/preview?kind=development`, { method: "POST", body: {} });
  const previewPath = preview.json.data.url;
  const page = await request(previewPath);
  assert.equal(page.status, 200);
  assert.match(page.text, /AI 美术工作流测试项目/);
  assert.match(page.text, /工作流拆解/);

  const bad = await request(previewPath.slice(0, -4) + "0000");
  assert.equal(bad.status, 403);

  const restore = await request(`/api/admin/content/${developmentId}/revisions/restore?kind=development`, {
    method: "POST",
    body: { revisionId: revisions.json.data[0].id },
  });
  assert.equal(restore.status, 200);
  assert.equal(restore.json.data.data.summary, "验证草稿隔离与发布链路。");

  const crossSite = await request(`/api/admin/content/${developmentId}/publish?kind=development`, {
    method: "POST",
    body: {},
    headers: { Origin: "https://evil.example" },
  });
  assert.equal(crossSite.status, 403);
});

test("发布后前台可读，置顶排序生效，下架后立即失效", async () => {
  await request(`/api/admin/content/${developmentId}?kind=development`, {
    method: "PUT",
    body: {
      status: "draft",
      data: {
        title: "AI 美术工作流测试项目",
        category: "art-workflow",
        status: "in-progress",
        summary: "验证草稿隔离与发布链路。",
        blocks: [{ type: "paragraph", text: "正文第一段" }],
      },
    },
  });
  assert.equal((await request(`/api/admin/content/${developmentId}/publish?kind=development`, { method: "POST", body: {} })).status, 200);

  const detail = await request(`/api/public/development/${developmentId}`);
  assert.equal(detail.status, 200);
  assert.equal(detail.json.category, "art-workflow");
  assert.equal(detail.json.blocks.length, 1);

  const second = await request("/api/admin/content", {
    method: "POST",
    body: {
      kind: "development",
      status: "published",
      pinned: true,
      data: {
        title: "置顶原型",
        category: "prototype",
        status: "experiment",
        summary: "置顶排序验证。",
      },
    },
  });
  assert.equal(second.status, 201);

  const list = await request("/api/public/development");
  assert.equal(list.json.projects[0].id, second.json.data.id);
  assert.equal(list.json.projects[1].id, developmentId);

  assert.equal((await request(`/api/admin/content/${developmentId}/unpublish?kind=development`, { method: "POST", body: {} })).status, 200);
  assert.equal((await request(`/api/public/development/${developmentId}`)).status, 404);
  const afterList = await request("/api/public/development");
  assert.ok(!afterList.json.projects.some(item => item.id === developmentId));
});

test("游戏策划内容：模块自动生成 Markdown 正文", async () => {
  const created = await request("/api/admin/content", {
    method: "POST",
    body: {
      kind: "design",
      status: "draft",
      data: {
        title: "CMS 策划内容测试",
        category: "research",
        template: "concept",
        summary: "验证 design 正文生成。",
        tags: "测试",
        blocks: [
          { type: "heading", text: "研究背景", level: 2 },
          { type: "paragraph", text: "这是正文段落。" },
        ],
      },
    },
  });
  assert.equal(created.status, 201);
  assert.match(created.json.data.data.body, /## 研究背景/);
  assert.match(created.json.data.data.body, /这是正文段落/);

  const id = created.json.data.id;
  assert.ok(!(await request("/api/design-articles")).json.data.some(item => String(item.id) === String(id)));
  await request(`/api/admin/content/${id}/publish?kind=design`, { method: "POST", body: {} });
  const published = (await request("/api/design-articles")).json.data.find(item => String(item.id) === String(id));
  assert.ok(published);
  assert.match(published.body, /研究背景/);
});

test("游戏作品新增、修改、删除与公开列表同步", async () => {
  const created = await request("/api/admin/content", {
    method: "POST",
    body: {
      kind: "project",
      status: "published",
      data: {
        title: "CMS 作品测试",
        category: "独立开发",
        project_type: "原型",
        status: "开发中",
        project_date: "2026-12-05",
        intro: "作品简介",
        screenshotSet: [{ url: "/uploads/1783265724183.webp" }],
      },
    },
  });
  assert.equal(created.status, 201);
  const id = created.json.data.id;
  assert.match(String(id), /^\d+$/);

  const publicItem = (await request("/api/projects")).json.data.find(item => String(item.id) === String(id));
  assert.ok(publicItem);
  assert.equal(publicItem.screenshotSet.length, 1);

  const updated = await request(`/api/admin/content/${id}?kind=project`, {
    method: "PUT",
    body: { status: "published", data: { title: "CMS 作品测试（改）" } },
  });
  assert.equal(updated.status, 200);
  assert.equal(updated.json.data.title, "CMS 作品测试（改）");

  assert.equal((await request(`/api/admin/content/${id}?kind=project`, { method: "DELETE" })).status, 200);
  assert.ok(!(await request("/api/projects")).json.data.some(item => String(item.id) === String(id)));
});

test("简历与站点设置保存后公开接口生效", async () => {
  const profile = await request("/api/admin/profile");
  const next = { ...profile.json.data, motto: "自动化测试格言" };
  assert.equal((await request("/api/admin/profile", { method: "PUT", body: next })).status, 200);
  assert.equal((await request("/api/profile")).json.data.motto, "自动化测试格言");

  const settings = await request("/api/admin/settings");
  const saved = await request("/api/admin/settings", { method: "PUT", body: { ...settings.json.data, tagline: "测试标语" } });
  assert.equal(saved.status, 200);
  assert.equal((await request("/api/admin/settings")).json.data.tagline, "测试标语");
});

test("本地素材：小文件上传、重命名、缩略图、删除", async () => {
  const content = Buffer.from("<svg xmlns='http://www.w3.org/2000/svg' width='10' height='10'/>");
  const init = await request("/api/admin/media/init", {
    method: "POST",
    body: { name: "test-icon.svg", size: content.length, mime: "image/svg+xml" },
  });
  assert.equal(init.status, 200);
  assert.equal(init.json.data.mode, "single");

  const plan = init.json.data;
  const put = await fetch(base + plan.uploadUrl, {
    method: "PUT",
    headers: { Cookie: cookie, "Content-Type": "image/svg+xml" },
    body: content,
  });
  assert.equal(put.status, 200);

  const complete = await request(`/api/admin/media/uploads/${plan.uploadId}/complete`, { method: "POST", body: {} });
  assert.equal(complete.status, 201);
  const asset = complete.json.data;
  assert.equal(asset.size, content.length);
  assert.ok(fs.existsSync(path.join(config.root, asset.objectKey)));

  const renamed = await request(`/api/admin/media/${asset.id}`, { method: "PATCH", body: { name: "renamed-icon.svg", thumbUrl: asset.url } });
  assert.equal(renamed.json.data.name, "renamed-icon.svg");
  assert.equal(renamed.json.data.thumbUrl, asset.url);

  const list = await request("/api/admin/media");
  assert.ok(list.json.data.some(item => item.id === asset.id));
  assert.equal(list.json.config.mode, "local");

  assert.equal((await request(`/api/admin/media/${asset.id}`, { method: "DELETE" })).status, 200);
  assert.ok(!fs.existsSync(path.join(config.root, asset.objectKey)));
});

test("分片上传：超过阈值自动切块并完整合并", async () => {
  const size = 2.5 * 1024 * 1024;
  const content = crypto.randomBytes(size);
  const init = await request("/api/admin/media/init", {
    method: "POST",
    body: { name: "big-video.mp4", size, mime: "video/mp4" },
  });
  assert.equal(init.json.data.mode, "multipart");
  assert.equal(init.json.data.partCount, 3);

  const plan = init.json.data;
  for (const part of plan.partUrls) {
    const start = (part.number - 1) * plan.partSize;
    const end = Math.min(size, start + plan.partSize);
    const response = await fetch(base + part.url, {
      method: "PUT",
      headers: { Cookie: cookie, "Content-Type": "application/octet-stream" },
      body: content.subarray(start, end),
    });
    assert.equal(response.status, 200);
  }
  const complete = await request(`/api/admin/media/uploads/${plan.uploadId}/complete`, {
    method: "POST",
    body: { parts: plan.partUrls.map(part => ({ number: part.number })) },
  });
  assert.equal(complete.status, 201);
  assert.equal(complete.json.data.size, size);
  assert.equal(fs.statSync(path.join(config.root, complete.json.data.objectKey)).size, size);
});

test("超过 200MB 的视频进入分片模式（默认阈值）", async () => {
  const otherDir = fs.mkdtempSync(path.join(os.tmpdir(), "flora-cms-200mb-"));
  const other = await createApp(makeConfig({ DATA_DIR: otherDir, MULTIPART_THRESHOLD_MB: "", MULTIPART_PART_MB: "" }));
  const otherServer = http.createServer(other.handler);
  await new Promise(resolve => otherServer.listen(0, "127.0.0.1", resolve));
  const otherBase = `http://127.0.0.1:${otherServer.address().port}`;
  try {
    const loginResponse = await fetch(otherBase + "/api/admin/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "admin@flora.local", password }),
    });
    const session = loginResponse.headers.getSetCookie()[0].split(";")[0];
    const response = await fetch(otherBase + "/api/admin/media/init", {
      method: "POST",
      headers: { "Content-Type": "application/json", Cookie: session },
      body: JSON.stringify({ name: "200mb-plus.mp4", size: 201 * 1024 * 1024, mime: "video/mp4" }),
    });
    const payload = await response.json();
    assert.equal(response.status, 200);
    assert.equal(payload.data.mode, "multipart");
    assert.ok(payload.data.partUrls.length > 20);
    await fetch(otherBase + `/api/admin/media/uploads/${payload.data.uploadId}`, { method: "DELETE", headers: { Cookie: session } });
  } finally {
    await new Promise(resolve => otherServer.close(resolve));
    fs.rmSync(otherDir, { recursive: true, force: true });
  }
});

test("独立存储实例重新加载后数据仍然保留（持久化）", async () => {
  await request("/api/admin/content", {
    method: "POST",
    body: {
      kind: "development",
      status: "draft",
      data: { title: "持久化验证", category: "engineering", status: "completed", summary: "重新加载后仍在。" },
    },
  });

  const restarted = await createApp(config);
  const restartedServer = http.createServer(restarted.handler);
  await new Promise(resolve => restartedServer.listen(0, "127.0.0.1", resolve));
  const restartedBase = `http://127.0.0.1:${restartedServer.address().port}`;
  const response = await fetch(restartedBase + "/api/admin/content?kind=development", { headers: { Cookie: cookie } });
  const payload = await response.json();
  assert.ok(payload.data.some(item => item.title === "持久化验证"));
  await new Promise(resolve => restartedServer.close(resolve));
});

test("后台可编辑《烽火邮局》项目，策划类内容沿用既有校验", async () => {
  const saved = await request("/api/admin/content/2?kind=project", {
    method: "PUT",
    body: { data: { subtitle: "烽火邮局：作品资料" } },
  });
  assert.equal(saved.status, 200);
  assert.equal(saved.json.data.data.subtitle, "烽火邮局：作品资料");

  const blocked = await request("/api/admin/content", {
    method: "POST",
    body: {
      kind: "design",
      status: "draft",
      data: { title: "烽火邮局 资料", category: "research", summary: "关键词校验" },
    },
  });
  assert.equal(blocked.status, 400);
  assert.match(blocked.json.error, /烽火邮局/);
});

test("静态站点与后台资源可访问，服务端文件不可下载", async () => {
  const index = await request("/");
  assert.equal(index.status, 200);
  assert.match(index.text, /id="root"/);
  assert.equal((await request("/admin/main.js")).status, 200);
  assert.equal((await request("/server/config.mjs")).status, 404);
  assert.equal((await request("/.env")).status, 404);
});

test("文档附件同时提供预览与下载入口", async () => {
  const { renderAttachmentList, renderBlocks } = await import("../shared/blocks.js");
  const list = renderAttachmentList([{ name: "技术方案.docx", url: "/uploads/plan.docx", size: "1.2 MB" }]);
  assert.match(list, /data-preview-url="\/uploads\/plan\.docx"/);
  assert.match(list, />预览</);
  assert.match(list, /download>下载</);
  assert.match(list, /技术方案\.docx/);

  const block = renderBlocks([{ type: "attachment", name: "复盘.pdf", url: "/uploads/review.pdf" }]);
  assert.match(block, /data-preview-url="\/uploads\/review\.pdf"/);
  assert.match(block, />预览</);
  assert.match(block, />下载</);

  assert.equal(renderAttachmentList([{ name: "无地址", url: "" }]), "");
});

test("TA 项目允许暂存，发布前必须选择有效主分类", async () => {
  const { normalizeContent } = await import("../server/validate.mjs");
  const data = { title: "角色动画", category: "technical-art", status: "completed", summary: "步态同步" };
  const submit = status => normalizeContent("development", { data, status });
  assert.equal(submit("draft").status, "draft");
  assert.throws(() => submit("published"), /TA 主分类/);
  data.projectType = "UE5";
  assert.throws(() => submit("published"), /TA 主分类/);
  data.projectType = "角色绑定与动画";
  assert.equal(submit("published").data.projectType, data.projectType);
});
