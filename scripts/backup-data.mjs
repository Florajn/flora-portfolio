#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function digest(file) {
  return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex");
}

export function backupData(root = ROOT, stamp = new Date()) {
  const id = stamp.toISOString().replace(/[:.]/g, "-");
  const target = path.join(root, "backups", id);
  fs.mkdirSync(path.join(target, "data"), { recursive: true });
  const manifest = { createdAt: stamp.toISOString(), files: [] };

  const sources = [];
  const dataDir = path.join(root, "data");
  if (fs.existsSync(dataDir)) {
    for (const name of fs.readdirSync(dataDir)) {
      if (name.endsWith(".json")) sources.push({ from: path.join(dataDir, name), to: path.join(target, "data", name) });
    }
  }
  const localDb = path.join(root, ".data", "db.json");
  if (fs.existsSync(localDb)) sources.push({ from: localDb, to: path.join(target, "db.local.json") });

  for (const source of sources) {
    fs.copyFileSync(source.from, source.to);
    manifest.files.push({
      file: path.relative(target, source.to),
      bytes: fs.statSync(source.to).size,
      sha256: digest(source.to),
    });
  }
  fs.writeFileSync(path.join(target, "manifest.json"), JSON.stringify(manifest, null, 2));
  return { dir: target, manifest };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = backupData();
  console.log("已备份 " + result.manifest.files.length + " 个文件到 " + result.dir);
  for (const file of result.manifest.files) {
    console.log(`  ${file.file}  ${file.bytes} bytes  ${file.sha256.slice(0, 12)}…`);
  }
}
