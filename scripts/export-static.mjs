#!/usr/bin/env node
/**
 * 把本地 CMS 中已发布的内容导出为静态 JSON，供 GitHub Pages 等纯静态部署读取。
 * 用法：npm run export-static
 * 导出后需要把 data/*.json 一起提交并发布，线上才会更新。
 */
import fs from "node:fs";
import path from "node:path";
import { getConfig, ROOT } from "../server/config.mjs";
import { createStore } from "../server/store/index.mjs";
import { designPayload, developmentPayload, projectPayload } from "../server/public-api.mjs";

const config = getConfig({ ...process.env, DATA_MODE: "local", DATA_DIR: process.env.DATA_DIR || ".data" });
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
