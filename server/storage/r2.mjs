import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { objectKeyFor, safeFileName } from "./local.mjs";

function hex(buffer) {
  return Buffer.from(buffer).toString("hex");
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function hmac(key, value) {
  return crypto.createHmac("sha256", key).update(value).digest();
}

function rfc3986(value) {
  return encodeURIComponent(value).replace(/[!'()*]/g, char => "%" + char.charCodeAt(0).toString(16).toUpperCase());
}

function amzDate(date = new Date()) {
  return date.toISOString().replace(/[:-]|\.\d{3}/g, "");
}

function signingKey(secret, date, region, service) {
  const kDate = hmac("AWS4" + secret, date);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, service);
  return hmac(kService, "aws4_request");
}

export class R2Storage {
  constructor(config) {
    this.config = config;
    this.mode = "r2";
    this.region = "auto";
    this.service = "s3";
    this.host = `${config.r2.accountId}.r2.cloudflarestorage.com`;
    this.bucket = config.r2.bucket;
    this.publicBase = config.r2.publicBase;
  }

  /**
   * 无状态上传令牌：Serverless 环境下 init 与 complete 可能落在不同实例，
   * 因此把 key / R2 UploadId / 元数据签名后交给客户端回传，而不是只存内存。
   */
  encodeSession(payload) {
    const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const signature = crypto.createHmac("sha256", this.config.sessionSecret).update(body).digest("hex");
    return body + "." + signature;
  }

  decodeSession(token) {
    const match = /^([A-Za-z0-9_-]+)\.([0-9a-f]{64})$/.exec(String(token || ""));
    if (!match) throw Object.assign(new Error("上传会话无效。"), { status: 400 });
    const expected = crypto.createHmac("sha256", this.config.sessionSecret).update(match[1]).digest("hex");
    if (expected.length !== match[2].length || !crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(match[2]))) {
      throw Object.assign(new Error("上传会话签名无效。"), { status: 400 });
    }
    return JSON.parse(Buffer.from(match[1], "base64url").toString("utf8"));
  }

  canonicalPath(key) {
    return "/" + this.bucket + "/" + key.split("/").map(rfc3986).join("/");
  }

  presign(key, { method = "PUT", expires = 900, query = {} } = {}) {
    const date = new Date();
    const stamp = amzDate(date);
    const day = stamp.slice(0, 8);
    const scope = `${day}/${this.region}/${this.service}/aws4_request`;
    const params = {
      "X-Amz-Algorithm": "AWS4-HMAC-SHA256",
      "X-Amz-Credential": `${this.config.r2.accessKeyId}/${scope}`,
      "X-Amz-Date": stamp,
      "X-Amz-Expires": String(expires),
      "X-Amz-SignedHeaders": "host",
      ...Object.fromEntries(Object.entries(query).map(([name, value]) => [name, String(value)])),
    };
    const canonicalQuery = Object.keys(params)
      .sort()
      .map(name => `${rfc3986(name)}=${rfc3986(params[name])}`)
      .join("&");
    const canonicalRequest = [
      method,
      this.canonicalPath(key),
      canonicalQuery,
      `host:${this.host}\n`,
      "host",
      "UNSIGNED-PAYLOAD",
    ].join("\n");
    const stringToSign = ["AWS4-HMAC-SHA256", stamp, scope, sha256(canonicalRequest)].join("\n");
    const signature = hex(hmac(signingKey(this.config.r2.secretAccessKey, day, this.region, this.service), stringToSign));
    return `https://${this.host}${this.canonicalPath(key)}?${canonicalQuery}&X-Amz-Signature=${signature}`;
  }

  async signedFetch(key, { method = "POST", query = {}, body = "", contentType } = {}) {
    const date = new Date();
    const stamp = amzDate(date);
    const day = stamp.slice(0, 8);
    const scope = `${day}/${this.region}/${this.service}/aws4_request`;
    const params = Object.fromEntries(Object.entries(query).map(([name, value]) => [name, String(value)]));
    const canonicalQuery = Object.keys(params)
      .sort()
      .map(name => `${rfc3986(name)}=${rfc3986(params[name])}`)
      .join("&");
    const payloadHash = sha256(body);
    const headers = {
      host: this.host,
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": stamp,
      ...(contentType ? { "content-type": contentType } : {}),
    };
    const signedHeaderNames = Object.keys(headers).sort();
    const canonicalHeaders = signedHeaderNames.map(name => `${name}:${headers[name]}\n`).join("");
    const canonicalRequest = [
      method,
      this.canonicalPath(key),
      canonicalQuery,
      canonicalHeaders,
      signedHeaderNames.join(";"),
      payloadHash,
    ].join("\n");
    const stringToSign = ["AWS4-HMAC-SHA256", stamp, scope, sha256(canonicalRequest)].join("\n");
    const signature = hex(hmac(signingKey(this.config.r2.secretAccessKey, day, this.region, this.service), stringToSign));
    const requestHeaders = {
      "x-amz-content-sha256": payloadHash,
      "x-amz-date": stamp,
      ...(contentType ? { "content-type": contentType } : {}),
      Authorization: `AWS4-HMAC-SHA256 Credential=${this.config.r2.accessKeyId}/${scope}, SignedHeaders=${signedHeaderNames.join(";")}, Signature=${signature}`,
    };
    const response = await fetch(`https://${this.host}${this.canonicalPath(key)}${canonicalQuery ? "?" + canonicalQuery : ""}`, {
      method,
      headers: requestHeaders,
      body: method === "GET" || method === "HEAD" ? undefined : body,
    });
    if (!response.ok) {
      const text = await response.text().catch(() => "");
      const message = /<Message>([^<]+)<\/Message>/.exec(text)?.[1] || text.slice(0, 200) || response.status;
      throw Object.assign(new Error("R2 请求失败：" + message), { status: 502 });
    }
    return response;
  }

  publicUrl(key) {
    return `${this.publicBase}/${key.split("/").map(encodeURIComponent).join("/")}`;
  }

  async beginUpload({ name, size, mime, hidden = false, prefix = "cms" }) {
    const key = objectKeyFor(name, hidden ? "cms/thumbs" : prefix);
    const multipart = size > this.config.multipartThreshold;
    const session = {
      key,
      name: safeFileName(name),
      size,
      mime: mime || "",
      hidden,
      folder: hidden ? "thumbs" : prefix,
      multipart,
      createdAt: Date.now(),
    };
    if (multipart) {
      const response = await this.signedFetch(key, { method: "POST", query: { uploads: "" } });
      const xml = await response.text();
      const r2UploadId = /<UploadId>([^<]+)<\/UploadId>/.exec(xml)?.[1];
      if (!r2UploadId) throw Object.assign(new Error("R2 未能创建分片上传任务。"), { status: 502 });
      session.r2UploadId = r2UploadId;
      session.partSize = this.config.multipartPartSize;
      session.partCount = Math.ceil(size / this.config.multipartPartSize);
    }
    const uploadId = this.encodeSession(session);
    return {
      uploadId,
      key,
      mode: multipart ? "multipart" : "single",
      partSize: session.partSize || size,
      partCount: session.partCount || 1,
      threshold: this.config.multipartThreshold,
      uploadUrl: multipart ? null : this.presign(key),
      partUrls: multipart
        ? Array.from({ length: session.partCount }, (_, index) => ({
            number: index + 1,
            url: this.presign(key, { query: { partNumber: index + 1, uploadId: session.r2UploadId } }),
          }))
        : [],
    };
  }

  session(uploadId) {
    const session = this.decodeSession(uploadId);
    if (Date.now() - Number(session.createdAt) > 6 * 3600 * 1000) {
      throw Object.assign(new Error("上传会话已过期。"), { status: 404 });
    }
    return session;
  }

  async completeUpload(uploadId, parts = []) {
    const session = this.session(uploadId);
    if (session.multipart) {
      const list = (parts || [])
        .map(part => ({ number: Number(part.number), etag: String(part.etag || "").replace(/&quot;/g, '"') }))
        .filter(part => part.number && part.etag)
        .sort((a, b) => a.number - b.number);
      if (list.length !== session.partCount) throw Object.assign(new Error("分片数量不完整。"), { status: 400 });
      const xml = `<CompleteMultipartUpload>${list
        .map(part => `<Part><PartNumber>${part.number}</PartNumber><ETag>${part.etag}</ETag></Part>`)
        .join("")}</CompleteMultipartUpload>`;
      await this.signedFetch(session.key, {
        method: "POST",
        query: { uploadId: session.r2UploadId },
        body: xml,
        contentType: "application/xml",
      });
    }
    return {
      key: session.key,
      url: this.publicUrl(session.key),
      size: session.size,
      mime: session.mime,
      name: session.name,
      hidden: session.hidden,
      folder: session.folder,
    };
  }

  async abortUpload(uploadId) {
    let session;
    try {
      session = this.session(uploadId);
    } catch {
      return;
    }
    if (session.multipart && session.r2UploadId) {
      await this.signedFetch(session.key, { method: "DELETE", query: { uploadId: session.r2UploadId } }).catch(() => {});
    }
  }

  async deleteObject(key) {
    await this.signedFetch(key, { method: "DELETE" });
  }

  async copyObjectTo(key, target) {
    if (!this.config.r2.publicBase) throw Object.assign(new Error("R2 未配置公共访问域名，无法读取压缩包。"), { status: 400 });
    const response = await fetch(this.publicUrl(key));
    if (!response.ok || !response.body) throw Object.assign(new Error("从 R2 读取压缩包失败。"), { status: 502 });
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await pipeline(Readable.fromWeb(response.body), fs.createWriteStream(target));
  }
}

export { objectKeyFor, safeFileName };
