import http from "node:http";
import { config } from "./config.mjs";
import { createApp } from "./app.mjs";

const { ctx, handler } = await createApp(config);
const server = http.createServer(handler);

server.listen(config.port, ctx.pages ? "127.0.0.1" : undefined, () => {
  const base = `http://localhost:${config.port}`;
  console.log("");
  console.log("  FLORA CMS 已启动");
  console.log("  ──────────────────────────────────────");
  console.log(`  前台        ${base}/#/home`);
  console.log(`  管理后台    ${base}/#/admin`);
  console.log(`  数据模式    ${config.dataMode}（${ctx.store.mode}）`);
  console.log(`  素材存储    ${ctx.storage.mode}${config.r2Enabled ? "" : "（未配置 R2，使用本地 uploads/cms）"}`);
  console.log(`  分片阈值    ${Math.round(config.multipartThreshold / 1024 / 1024)}MB`);
  if (!config.adminPasswordHash) {
    console.log("");
    console.log("  ⚠ 尚未配置管理员密码：设置 ADMIN_PASSWORD_HASH 后重启，");
    console.log("    或运行 npm run hash-password -- \"你的密码\" 写入 .env");
  }
  for (const warning of config.warnings) console.log("  ⚠ " + warning);
  console.log("");
});

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
