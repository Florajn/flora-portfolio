import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const SAFE = /[^\w.\-()\u4e00-\u9fa5]+/g;

export function safeFileName(name) {
  const base = path.basename(String(name || "file")).replace(SAFE, "_").slice(-120);
  return base || "file";
}

export function objectKeyFor(name, prefix = "cms") {
  const date = new Date();
  const stamp = `${date.getFullYear()}${String(date.getMonth() + 1).padStart(2, "0")}`;
  return `${prefix}/${stamp}/${crypto.randomBytes(6).toString("hex")}-${safeFileName(name)}`;
}

export class LocalStorage {
  constructor(config) {
    this.config = config;
    this.mode = "local";
    this.uploads = new Map();
    this.root = path.join(config.root, "uploads");
    this.cmsDir = path.join(this.root, "cms");
    this.tmpDir = path.join(config.dataDir, "tmp-uploads");
    fs.mkdirSync(this.cmsDir, { recursive: true });
    fs.mkdirSync(this.tmpDir, { recursive: true });
    setInterval(() => this.cleanup(), 30 * 60 * 1000).unref?.();
  }

  cleanup() {
    const cutoff = Date.now() - 2 * 3600 * 1000;
    for (const [id, session] of this.uploads) {
      if (session.createdAt < cutoff) this.abortUpload(id).catch(() => {});
    }
  }

  async beginUpload({ name, size, mime, prefix = "cms", hidden = false }) {
    const uploadId = crypto.randomUUID();
    const useMultipart = size > this.config.multipartThreshold;
    const fileName = `${Date.now().toString(36)}-${crypto.randomBytes(4).toString("hex")}-${safeFileName(name)}`;
    const key = "uploads/cms/" + fileName;
    const session = {
      id: uploadId,
      key,
      fileName,
      prefix: hidden ? "thumbs" : prefix,
      name: safeFileName(name),
      size,
      mime: mime || "",
      hidden,
      multipart: useMultipart,
      partSize: this.config.multipartPartSize,
      parts: new Map(),
      createdAt: Date.now(),
      file: path.join(this.tmpDir, uploadId + ".part"),
    };
    this.uploads.set(uploadId, session);
    if (!useMultipart) {
      fs.writeFileSync(session.file, Buffer.alloc(0));
    }
    const base = "/api/admin/media/uploads/" + uploadId;
    return {
      uploadId,
      key,
      mode: useMultipart ? "multipart" : "single",
      partSize: session.partSize,
      partCount: useMultipart ? Math.ceil(size / session.partSize) : 1,
      threshold: this.config.multipartThreshold,
      uploadUrl: useMultipart ? null : base,
      partUrls: useMultipart
        ? Array.from({ length: Math.ceil(size / session.partSize) }, (_, index) => ({ number: index + 1, url: `${base}/parts/${index + 1}` }))
        : [],
    };
  }

  session(uploadId) {
    const session = this.uploads.get(uploadId);
    if (!session) throw Object.assign(new Error("上传会话不存在或已过期。"), { status: 404 });
    return session;
  }

  async writeSingle(uploadId, buffer) {
    const session = this.session(uploadId);
    if (session.multipart) throw Object.assign(new Error("该文件需要使用分片上传。"), { status: 400 });
    fs.writeFileSync(session.file, buffer);
    session.received = buffer.length;
  }

  async writePart(uploadId, number, buffer) {
    const session = this.session(uploadId);
    if (!session.multipart) throw Object.assign(new Error("该文件不是分片上传。"), { status: 400 });
    const index = Number(number);
    if (!Number.isInteger(index) || index < 1 || index > Math.ceil(session.size / session.partSize)) {
      throw Object.assign(new Error("分片序号无效。"), { status: 400 });
    }
    fs.writeFileSync(session.file + "." + index, buffer);
    session.parts.set(index, buffer.length);
  }

  async completeUpload(uploadId, parts = []) {
    const session = this.session(uploadId);
    const finalFile = path.join(this.cmsDir, session.fileName);
    fs.mkdirSync(path.dirname(finalFile), { recursive: true });
    if (session.multipart) {
      const count = Math.ceil(session.size / session.partSize);
      const received = parts.length ? parts.map(part => Number(part.number)) : [...session.parts.keys()];
      for (let index = 1; index <= count; index += 1) {
        if (!received.includes(index)) throw Object.assign(new Error("分片不完整，请重试上传。"), { status: 400 });
      }
      const output = fs.createWriteStream(finalFile);
      for (let index = 1; index <= count; index += 1) {
        const partFile = session.file + "." + index;
        output.write(fs.readFileSync(partFile));
        fs.rmSync(partFile, { force: true });
      }
      await new Promise((resolve, reject) => output.end(error => (error ? reject(error) : resolve())));
    } else {
      fs.copyFileSync(session.file, finalFile);
    }
    fs.rmSync(session.file, { force: true });
    this.uploads.delete(uploadId);
    const stat = fs.statSync(finalFile);
    return {
      key: session.key,
      url: "/uploads/cms/" + encodeURIComponent(session.fileName),
      size: stat.size,
      mime: session.mime,
      name: session.name,
      hidden: session.hidden,
      folder: session.prefix,
    };
  }

  async abortUpload(uploadId) {
    const session = this.uploads.get(uploadId);
    if (!session) return;
    fs.rmSync(session.file, { force: true });
    for (let index = 1; index <= Math.ceil(session.size / session.partSize) + 1; index += 1) {
      fs.rmSync(session.file + "." + index, { force: true });
    }
    this.uploads.delete(uploadId);
  }

  async deleteObject(key) {
    const file = path.join(this.root, key.replace(/^uploads\//, ""));
    fs.rmSync(file, { force: true });
  }

  async copyObjectTo(key, target) {
    const file = path.join(this.root, key.replace(/^uploads\//, ""));
    if (!fs.existsSync(file)) throw Object.assign(new Error("素材文件不存在。"), { status: 404 });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await fs.promises.copyFile(file, target);
  }
}
