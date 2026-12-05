import fs from "node:fs";
import path from "node:path";

export const BANNED_CONTENT = /烽火邮局|烽火\s*邮局|fire\s*post|firepost/i;

export function readJson(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, "utf8"));
  } catch {
    return fallback;
  }
}

export function defaultSettings() {
  return {
    siteName: "FLORA",
    tagline: "游戏策划 / 游戏开发 · 作品集",
    seoDescription: "FLORA 的游戏策划、游戏开发与 AI 美术工作流作品集。",
    contactEmail: "3239813045@qq.com",
    footerNote: "© FLORA · 保留所有权利",
    analyticsEndpoint: "https://flora-private-analytics.flora-fxy.workers.dev",
    developmentEndpoint: "/api/public/development",
    socialLinks: [],
  };
}

function toDate(value, fallback) {
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}/.test(value)) {
    const time = Date.parse(value);
    if (!Number.isNaN(time)) return new Date(time).toISOString();
  }
  return fallback;
}

export function isBannedRecord(record) {
  return BANNED_CONTENT.test(String(record?.title || "")) ||
    BANNED_CONTENT.test(String(record?.slug || "")) ||
    BANNED_CONTENT.test(String(record?.summary || "")) ||
    BANNED_CONTENT.test(String(record?.intro || ""));
}

export function collectLegacyMedia(root) {
  const dir = path.join(root, "uploads");
  const media = [];
  if (!fs.existsSync(dir)) return media;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (!entry.isFile() || entry.name.startsWith(".")) continue;
    const file = path.join(dir, entry.name);
    const stat = fs.statSync(file);
    media.push({
      id: "legacy-" + Buffer.from(entry.name).toString("hex").slice(0, 40),
      name: entry.name,
      objectKey: "uploads/" + entry.name,
      url: "/uploads/" + encodeURIComponent(entry.name),
      thumbUrl: "",
      size: stat.size,
      mime: "",
      folder: "legacy",
      managed: false,
      createdAt: stat.mtime.toISOString(),
    });
  }
  return media;
}

export function buildSeed(root, now = Date.now()) {
  const stamp = new Date(now).toISOString();
  const projects = readJson(path.join(root, "data", "projects.json"), []);
  const articles = readJson(path.join(root, "data", "design-articles.json"), []);
  const profile = readJson(path.join(root, "data", "profile.json"), {});
  const content = [];
  const skipped = [];

  (Array.isArray(projects) ? projects : []).forEach((project, index) => {
    if (isBannedRecord(project)) {
      skipped.push({ kind: "project", title: project.title, reason: "禁用的《烽火邮局》相关内容" });
      return;
    }
    content.push({
      id: String(project.id ?? index + 1),
      kind: "project",
      title: project.title || "未命名作品",
      category: project.category || "团队项目",
      status: project.publishStatus === "draft" ? "draft" : "published",
      pinned: false,
      sortOrder: index,
      slug: project.slug || "",
      legacyId: String(project.id ?? ""),
      data: project,
      createdAt: toDate(project.project_date, stamp),
      updatedAt: stamp,
      publishedAt: project.publishStatus === "draft" ? null : toDate(project.project_date, stamp),
      revision: 1,
    });
  });

  (Array.isArray(articles) ? articles : []).forEach((article, index) => {
    if (isBannedRecord(article)) {
      skipped.push({ kind: "design", title: article.title, reason: "禁用的《烽火邮局》相关内容" });
      return;
    }
    content.push({
      id: String(article.id ?? index + 1),
      kind: "design",
      title: article.title || "未命名内容",
      category: article.category || "concept",
      status: article.status === "draft" ? "draft" : "published",
      pinned: false,
      sortOrder: Number.isInteger(article.order) ? article.order : index,
      slug: article.slug || "",
      legacyId: String(article.id ?? ""),
      data: article,
      createdAt: toDate(article.publishDate, stamp),
      updatedAt: stamp,
      publishedAt: article.status === "draft" ? null : toDate(article.publishDate, stamp),
      revision: 1,
    });
  });

  return {
    version: 1,
    createdAt: stamp,
    content,
    revisions: [],
    media: collectLegacyMedia(root),
    adminUsers: [],
    settings: defaultSettings(),
    profile,
    skipped,
  };
}
