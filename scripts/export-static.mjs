#!/usr/bin/env node
/**
 * 把本地 CMS 中已发布的内容导出为静态 JSON，供 GitHub Pages 等纯静态部署读取。
 * 用法：npm run export-static
 * 导出后需要把 data/*.json 一起提交并发布，线上才会更新。
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { getConfig, ROOT } from "../server/config.mjs";
import { createStore } from "../server/store/index.mjs";
import { designPayload, developmentPayload, projectPayload } from "../server/public-api.mjs";

const config = getConfig({ ...process.env, DATA_MODE: "local", DATA_DIR: process.env.DATA_DIR || ".data" });

/**
 * 后台新上传的素材保存在 uploads/cms（不进 Git）。导出前把它们复制到 uploads/
 * 并改写内容里的引用，纯静态部署才能访问到这些图片和文档。
 */
function promoteCmsUploads() {
  const dbFile = path.join(config.dataDir, "db.json");
  if (!fs.existsSync(dbFile)) return;
  const db = JSON.parse(fs.readFileSync(dbFile, "utf8"));
  const mapping = new Map();
  const collect = value => {
    if (typeof value === "string") {
      if (value.startsWith("/uploads/cms/")) mapping.set(value, "");
      return;
    }
    if (Array.isArray(value)) {
      value.forEach(collect);
      return;
    }
    if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  collect(db);

  for (const url of [...mapping.keys()]) {
    const source = path.join(ROOT, decodeURI(url));
    if (!fs.existsSync(source)) {
      console.warn("跳过不存在的上传文件：" + url);
      mapping.delete(url);
      continue;
    }
    const base = decodeURIComponent(url.split("/").pop() || "file").replace(/[\\/:*?"<>|]/g, "-");
    const hash = crypto.createHash("sha1").update(url).digest("hex").slice(0, 8);
    const name = hash + "-" + base;
    const target = path.join(ROOT, "uploads", name);
    if (!fs.existsSync(target)) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(source, target);
    }
    mapping.set(url, "/uploads/" + name);
  }
  if (!mapping.size) return;

  let count = 0;
  const apply = value => {
    if (typeof value === "string") {
      if (mapping.has(value)) {
        count += 1;
        return mapping.get(value);
      }
      return value;
    }
    if (Array.isArray(value)) return value.map(apply);
    if (value && typeof value === "object") {
      for (const key of Object.keys(value)) value[key] = apply(value[key]);
    }
    return value;
  };
  apply(db);
  fs.writeFileSync(dbFile, JSON.stringify(db, null, 2) + "\n");
  console.log(`已转存 ${mapping.size} 个上传文件，更新 ${count} 处引用`);
}

promoteCmsUploads();

const store = await createStore(config);
if (store.mode !== "local") {
  console.error("仅支持从本地内容库导出，请清空 DATA_MODE 环境变量后重试。");
  process.exit(1);
}

const [projects, designs, developments] = await Promise.all([
  store.listPublished({ kind: "project" }),
  store.listPublished({ kind: "design" }),
  store.listPublished({ kind: "development" }),
]);

function write(filename, value) {
  const target = path.join(ROOT, "data", filename);
  fs.writeFileSync(target, JSON.stringify(value, null, 2) + "\n");
  const count = Array.isArray(value) ? value.length : 1;
  console.log(`已导出 ${filename}（${count} 条）`);
}

function readExisting(filename) {
  try {
    const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", filename), "utf8"));
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

/** CMS 未显式排序（sortOrder=0）时沿用旧静态文件里的顺序，避免导出后列表顺序突变。 */
function keepExistingOrder(filename, items) {
  const previous = new Map(readExisting(filename).map(item => [String(item.id), item.order]));
  for (const item of items) {
    if (item.order) continue;
    const order = previous.get(String(item.id));
    if (order) item.order = order;
  }
  return items;
}

write("projects.json", keepExistingOrder("projects.json", projects.map(projectPayload)));
write("design-articles.json", keepExistingOrder("design-articles.json", designs.map(designPayload)));
write("development.json", developments.map(developmentPayload));

const profile = await store.getProfile();
fs.writeFileSync(path.join(ROOT, "data", "profile.json"), JSON.stringify(profile, null, 2) + "\n");
console.log("已导出 profile.json");
console.log("\n下一步：提交 data/ 下的变更并发布站点，线上即可读到最新已发布内容。");
