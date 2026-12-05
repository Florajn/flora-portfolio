#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";
import { hashPassword } from "../server/auth.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseArgs(argv) {
  const args = { password: "", email: "" };
  const rest = [];
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--email") args.email = argv[++index] || "";
    else rest.push(argv[index]);
  }
  args.password = rest[0] || "";
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (!args.password) {
  console.error("用法: npm run hash-password -- \"你的密码\" [--email admin@flora.local]");
  console.error("密码至少 8 个字符，不会被写入任何前端文件。");
  process.exit(1);
}
if (args.password.length < 8) {
  console.error("密码至少需要 8 个字符。");
  process.exit(1);
}

const hash = await hashPassword(args.password);
const envFile = path.join(root, ".env");
const lines = fs.existsSync(envFile) ? fs.readFileSync(envFile, "utf8").split(/\r?\n/) : [];
const secret = crypto.randomBytes(32).toString("hex");

function upsert(key, value) {
  const prefix = key + "=";
  const index = lines.findIndex(line => line.trim().startsWith(prefix));
  if (index >= 0) lines[index] = prefix + value;
  else lines.push(prefix + value);
}

upsert("ADMIN_EMAIL", args.email || "admin@flora.local");
upsert("ADMIN_PASSWORD_HASH", hash);
if (!lines.some(line => /^SESSION_SECRET=.+/.test(line.trim()))) {
  upsert("SESSION_SECRET", secret);
}
if (!lines.some(line => line.trim().startsWith("DATA_MODE="))) {
  upsert("DATA_MODE", "local");
}

fs.writeFileSync(envFile, lines.join("\n").replace(/\n{3,}/g, "\n\n"));
try {
  fs.chmodSync(envFile, 0o600);
} catch {}

console.log("");
console.log("已写入 " + envFile);
console.log("管理员邮箱: " + (args.email || "admin@flora.local"));
console.log("密码哈希已生成（明文密码不会保存）。");
console.log("重启服务后即可使用该账号登录 /#/admin。");
