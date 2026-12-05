#!/usr/bin/env node
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getConfig } from "../server/config.mjs";
import { createStore } from "../server/store/index.mjs";
import { buildSeed } from "../server/seed.mjs";
import { normalizeContent } from "../server/validate.mjs";
import { backupData } from "./backup-data.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const force = process.argv.includes("--force");

const backup = backupData(root);
console.log("① 已备份现有数据到 " + backup.dir);

const config = getConfig();
console.log(`② 数据模式：${config.dataMode}`);

let store;
try {
  store = await createStore(config);
} catch (error) {
  console.error("无法连接数据存储：" + error.message);
  if (config.dataMode === "supabase") {
    console.error("请先在 Supabase SQL Editor 中执行 supabase/init.sql。");
  }
  process.exit(1);
}

const seed = buildSeed(root);
const existing = await store.listContent({ includeAll: true });

let created = 0;
let overwritten = 0;
let kept = 0;

for (const item of seed.content) {
  const current = existing.find(entry => entry.kind === item.kind && entry.id === item.id);
  if (current && !force) {
    kept += 1;
    continue;
  }
  const payload = {
    id: item.id,
    kind: item.kind,
    title: item.title,
    category: item.category,
    status: item.status,
    pinned: item.pinned,
    sortOrder: item.sortOrder,
    slug: item.slug,
    data: item.data,
  };
  try {
    if (current) {
      const normalized = normalizeContent(item.kind, payload, current);
      await store.updateContent(item.id, normalized, { actor: "migration", label: "迁移覆盖" });
      overwritten += 1;
    } else {
      await store.createContent(payload, "migration");
      created += 1;
    }
  } catch (error) {
    console.error(`  ✗ ${item.kind}:${item.id} ${item.title} — ${error.message}`);
  }
}

if (Object.keys(await store.getProfile()).length === 0 && seed.profile && Object.keys(seed.profile).length) {
  await store.setProfile(seed.profile);
  console.log("   · 已导入个人简历数据");
}

const settings = await store.getSettings();
if (!settings.siteName) {
  await store.setSettings(seed.settings);
}

console.log("③ 迁移结果");
console.log(`   新增 ${created}，覆盖 ${overwritten}，保留 ${kept}`);
if (seed.skipped.length) {
  console.log("   按站点要求排除以下记录：");
  for (const item of seed.skipped) console.log(`     - ${item.kind} / ${item.title}（${item.reason}）`);
}
console.log("");
console.log("原始 data/*.json 未被修改；备份目录：" + backup.dir);
console.log("迁移不会删除已有作品，也不会改变既有页面地址（ID 保持不变）。");
