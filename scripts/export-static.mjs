#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { getConfig } from "../server/config.mjs";
import { createStore } from "../server/store/index.mjs";
import { collectStaticContent } from "../server/static-content.mjs";

const config = getConfig({ ...process.env, DATA_MODE: "local", DATA_DIR: process.env.DATA_DIR || ".data" });
const store = await createStore(config);
const { data, assets } = await collectStaticContent(store, config);

for (const [file, source] of assets) {
  const target = path.join(config.root, file);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.copyFileSync(source, target);
}
for (const [file, content] of data) {
  fs.writeFileSync(path.join(config.root, file), content);
  console.log("已导出 " + file);
}
console.log("已导出引用的本地素材：" + assets.size + " 个。");
console.log("提交导出的文件并发布站点后，正式站即可读取最新内容。");
