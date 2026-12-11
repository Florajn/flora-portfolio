import fs from "node:fs";
import path from "node:path";
import { designPayload, developmentPayload, projectPayload } from "./public-api.mjs";

export const PUBLISHED_UPLOADS = "uploads/cms-published/";
const MAX_GITHUB_FILE_BYTES = 100 * 1024 * 1024;
const localUploadUrl = /(?<![\w./-])(?:(https?:\/\/[^/\s"'<>]+))?\/uploads\/cms\/((?:[\w.%\u4e00-\u9fa5-]|\([^()\/\s]*\))+)/gi;
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

export async function collectStaticContent(store, config) {
  const [projects, designs, developments, profile] = await Promise.all([
    store.listPublished({ kind: "project" }),
    store.listPublished({ kind: "design" }),
    store.listPublished({ kind: "development" }),
    store.getProfile(),
  ]);

  const uploadRoot = path.join(config.root, "uploads", "cms");
  const assets = new Map();
  const configuredOrigin = new URL(config.siteUrl).origin;

  function rewrite(value) {
    if (typeof value === "string") {
      return value.replace(localUploadUrl, (reference, origin, encodedName) => {
        if (origin) {
          const address = new URL(origin);
          if (address.origin !== configuredOrigin && !localHosts.has(address.hostname)) return reference;
        }

        const name = decodeURIComponent(encodedName);
        if (!/^[\w.()\u4e00-\u9fa5-]+$/.test(name) || name.startsWith(".")) {
          throw new Error("公开内容引用了无效的本地素材路径。");
        }
        const target = PUBLISHED_UPLOADS + name;
        if (!assets.has(target)) {
          const source = path.join(uploadRoot, name);
          const stat = fs.lstatSync(source, { throwIfNoEntry: false });
          const relative = stat?.isFile() && path.relative(fs.realpathSync(uploadRoot), fs.realpathSync(source));
          if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
            throw new Error("找不到已发布内容引用的本地素材：" + name);
          }
          if (stat.size > MAX_GITHUB_FILE_BYTES) {
            throw new Error("素材超过 GitHub 的 100 MiB 单文件上限：" + name);
          }
          assets.set(target, source);
        }
        return "/" + PUBLISHED_UPLOADS + encodeURIComponent(name);
      });
    }
    if (Array.isArray(value)) return value.map(rewrite);
    if (value && typeof value === "object") {
      return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, rewrite(entry)]));
    }
    return value;
  }

  const data = new Map([
    ["data/projects.json", projects.map(projectPayload)],
    ["data/design-articles.json", designs.map(designPayload)],
    ["data/development.json", developments.map(developmentPayload)],
    ["data/profile.json", profile],
  ].map(([file, value]) => [file, JSON.stringify(rewrite(value), null, 2) + "\n"]));

  const gameDirs = [...new Set(developments.map(item => item.data?.game?.buildId).filter(id => /^[a-z0-9-]{4,64}$/.test(id || "")))];
  for (const buildId of gameDirs) {
    const source = path.join(config.gamesDir, buildId);
    const stat = fs.lstatSync(source, { throwIfNoEntry: false });
    if (!stat?.isDirectory()) continue;
    const walk = directory => {
      for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
        if (entry.name.startsWith(".")) continue;
        const target = path.join(directory, entry.name);
        if (entry.isDirectory()) {
          walk(target);
          continue;
        }
        if (!entry.isFile()) continue;
        const size = fs.statSync(target).size;
        if (size > MAX_GITHUB_FILE_BYTES) {
          throw new Error(`WebGL 构建文件超过 GitHub 的 100 MiB 单文件上限：${path.relative(source, target)}`);
        }
        assets.set("games/" + buildId + "/" + path.relative(source, target).split(path.sep).join("/"), target);
      }
    };
    walk(source);
  }

  return { data, assets };
}
