import fs from "node:fs";
import path from "node:path";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".mjs": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".webp": "image/webp",
  ".avif": "image/avif",
  ".gif": "image/gif",
  ".ico": "image/x-icon",
  ".mp4": "video/mp4",
  ".webm": "video/webm",
  ".mov": "video/quicktime",
  ".m4v": "video/x-m4v",
  ".mp3": "audio/mpeg",
  ".wav": "audio/wav",
  ".pdf": "application/pdf",
  ".doc": "application/msword",
  ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ".xls": "application/vnd.ms-excel",
  ".xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ".ppt": "application/vnd.ms-powerpoint",
  ".pptx": "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ".txt": "text/plain; charset=utf-8",
  ".md": "text/markdown; charset=utf-8",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
  ".ttf": "font/ttf",
  ".otf": "font/otf",
  ".glb": "model/gltf-binary",
  ".gltf": "model/gltf+json",
  ".zip": "application/zip",
  ".wasm": "application/wasm",
  ".data": "application/octet-stream",
  ".mem": "application/octet-stream",
  ".unityweb": "application/octet-stream",
};

export function mimeFor(file) {
  return MIME[path.extname(file).toLowerCase()] || "application/octet-stream";
}

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function sendJson(res, status, payload, headers = {}) {
  const body = JSON.stringify(payload);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Content-Length": Buffer.byteLength(body),
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...headers,
  });
  res.end(body);
}

export function sendText(res, status, text, headers = {}) {
  res.writeHead(status, {
    "Content-Type": "text/plain; charset=utf-8",
    "Content-Length": Buffer.byteLength(text),
    "Cache-Control": "no-store",
    ...headers,
  });
  res.end(text);
}

export async function readBuffer(req, limit) {
  const declared = Number(req.headers["content-length"] || 0);
  if (declared && limit && declared > limit) throw new HttpError(413, "请求体超过限制。");
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (limit && size > limit) throw new HttpError(413, "请求体超过限制。");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export async function readJson(req, limit = 1024 * 1024) {
  const buffer = await readBuffer(req, limit);
  if (!buffer.length) return {};
  try {
    return JSON.parse(buffer.toString("utf8"));
  } catch {
    throw new HttpError(400, "请求数据不是合法的 JSON。");
  }
}

export function parseCookies(req) {
  const header = req.headers.cookie || "";
  const cookies = {};
  for (const part of header.split(";")) {
    const index = part.indexOf("=");
    if (index < 0) continue;
    const key = part.slice(0, index).trim();
    const value = part.slice(index + 1).trim();
    if (key) cookies[key] = decodeURIComponent(value);
  }
  return cookies;
}

export function sessionCookie(name, value, { maxAge, secure }) {
  return [
    `${name}=${encodeURIComponent(value)}`,
    "Path=/",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${maxAge}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

const DENY_DIRS = new Set([
  ".git",
  ".data",
  ".tmp",
  "node_modules",
  "_baseline_1128",
  "backups",
  "server",
  "scripts",
  "tests",
  "supabase",
  "api",
  "shared",
]);

function isDenied(root, target) {
  const relative = path.relative(root, target);
  if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) return true;
  const segments = relative.split(/[\\/]/);
  if (segments.some(segment => segment.startsWith("."))) return true;
  if (DENY_DIRS.has(segments[0]) && segments[0] !== "shared") return true;
  if (segments[0] === "shared" && segments.length > 1 && !segments[1].endsWith(".js")) return true;
  if (/^(package\.json|vercel\.json|CMS\.md)$/.test(relative)) return true;
  return false;
}

export async function serveStatic(req, res, url, root) {
  let pathname;
  try {
    pathname = decodeURIComponent(url.pathname);
  } catch {
    sendText(res, 400, "Bad request");
    return;
  }
  if (pathname === "/" || pathname === "") pathname = "/index.html";
  const target = path.resolve(root, "." + pathname);
  if (isDenied(root, target)) {
    sendText(res, 404, "Not found");
    return;
  }
  let stat;
  try {
    stat = await fs.promises.stat(target);
  } catch {
    sendText(res, 404, "Not found");
    return;
  }
  if (stat.isDirectory()) {
    const index = path.join(target, "index.html");
    try {
      stat = await fs.promises.stat(index);
      return streamFile(req, res, index, stat, url.pathname.endsWith("/"), root);
    } catch {
      sendText(res, 404, "Not found");
      return;
    }
  }
  return streamFile(req, res, target, stat, false, root);
}

async function streamFile(req, res, file, stat, directory, root) {
  const relative = path.relative(root, file);
  const inGames = relative.split(/[\\/]/)[0] === "games";
  let contentFile = file;
  let encoding = "";
  if (inGames && /\.br$/i.test(file)) {
    contentFile = file.slice(0, -3);
    encoding = "br";
  } else if (inGames && /\.gz$/i.test(file)) {
    contentFile = file.slice(0, -3);
    encoding = "gzip";
  }
  const type = mimeFor(contentFile);
  const headers = {
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Accept-Ranges": "bytes",
  };
  if (encoding) {
    headers["Content-Encoding"] = encoding;
    headers["Vary"] = "Accept-Encoding";
  }
  if (inGames) {
    headers["Cross-Origin-Resource-Policy"] = "same-origin";
    headers["Cache-Control"] = /\.(html)$/i.test(file)
      ? "no-cache"
      : "public, max-age=31536000, immutable";
  } else if (/\.(html)$/i.test(file)) {
    headers["Cache-Control"] = "no-cache";
  } else if (/\.(js|css)$/i.test(file)) {
    headers["Cache-Control"] = "no-cache";
  } else if (/[\\/]uploads[\\/]/.test(file)) {
    headers["Cache-Control"] = "public, max-age=604800, immutable";
  } else {
    headers["Cache-Control"] = "public, max-age=3600";
  }
  const range = req.headers.range;
  if (range && type.startsWith("video/")) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Math.min(Number(match[2]), stat.size - 1) : stat.size - 1;
      if (start > end || start >= stat.size) {
        res.writeHead(416, { "Content-Range": `bytes */${stat.size}` });
        res.end();
        return;
      }
      headers["Content-Range"] = `bytes ${start}-${end}/${stat.size}`;
      headers["Content-Length"] = end - start + 1;
      res.writeHead(206, headers);
      fs.createReadStream(file, { start, end }).pipe(res);
      return;
    }
  }
  headers["Content-Length"] = stat.size;
  res.writeHead(200, headers);
  if (req.method === "HEAD") {
    res.end();
    return;
  }
  const stream = fs.createReadStream(file);
  stream.on("error", () => res.destroy());
  stream.pipe(res);
}

export function originAllowed(req, siteUrl) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const requestOrigin = new URL(origin).origin;
    const configured = new URL(siteUrl).origin;
    const host = req.headers.host ? `http://${req.headers.host}` : "";
    return requestOrigin === configured || (host && requestOrigin === new URL(host).origin);
  } catch {
    return false;
  }
}

export function clientIp(req) {
  const forwarded = req.headers["x-forwarded-for"];
  if (typeof forwarded === "string" && forwarded) return forwarded.split(",")[0].trim();
  return req.socket?.remoteAddress || "unknown";
}
