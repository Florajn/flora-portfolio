import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const MAX_ENTRIES = 5000;
const MAX_PATH_DEPTH = 12;
const MAX_NAME_LENGTH = 240;

export class ZipError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

function decodeName(buffer, flags) {
  const utf8 = buffer.toString("utf8");
  if (flags & 0x800 || !utf8.includes("\uFFFD")) return utf8;
  return buffer.toString("latin1");
}

function findEndRecord(fd, size) {
  const tailSize = Math.min(size, 65_557);
  const buffer = Buffer.alloc(tailSize);
  fs.readSync(fd, buffer, 0, tailSize, size - tailSize);
  for (let index = buffer.length - 22; index >= 0; index -= 1) {
    if (buffer.readUInt32LE(index) === EOCD_SIGNATURE) {
      const commentLength = buffer.readUInt16LE(index + 20);
      if (index + 22 + commentLength <= buffer.length) {
        return { offset: size - tailSize + index, buffer, index };
      }
    }
  }
  throw new ZipError("压缩包结构无效或不是标准 ZIP 文件。");
}

function safeEntryName(raw) {
  const name = String(raw || "").replace(/\\/g, "/");
  if (!name || name.includes("\0")) throw new ZipError("压缩包内存在非法文件名。");
  if (/[<>:"|?*\x00-\x1f]/.test(name)) throw new ZipError("压缩包内存在非法文件名。");
  if (name.startsWith("/") || /^[a-z]:/i.test(name)) throw new ZipError("压缩包内存在绝对路径，已拒绝导入。");
  if (name.length > MAX_NAME_LENGTH) throw new ZipError("压缩包内文件路径过长。");
  const parts = name.split("/").filter(Boolean);
  if (!parts.length) return "";
  if (parts.length > MAX_PATH_DEPTH) throw new ZipError("压缩包目录层级过深。");
  if (parts.some(part => part === "." || part === "..")) throw new ZipError("压缩包内存在路径穿越，已拒绝导入。");
  return parts.join("/");
}

export function readZipEntries(file) {
  const fd = fs.openSync(file, "r");
  try {
    const stat = fs.fstatSync(fd);
    if (!stat.size) throw new ZipError("压缩包为空。");
    const end = findEndRecord(fd, stat.size);
    const record = end.buffer;
    const entries = record.readUInt16LE(end.index + 10);
    const directorySize = record.readUInt32LE(end.index + 12);
    const directoryOffset = record.readUInt32LE(end.index + 16);
    if (entries === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) {
      throw new ZipError("暂不支持 ZIP64 超大压缩包，请使用标准 ZIP 格式重新压缩。");
    }
    if (!entries) throw new ZipError("压缩包内没有任何文件。");
    if (entries > MAX_ENTRIES) throw new ZipError(`压缩包文件数量超过上限（${MAX_ENTRIES} 个）。`);
    if (directoryOffset + directorySize > stat.size) throw new ZipError("压缩包目录信息损坏。");

    const directory = Buffer.alloc(directorySize);
    fs.readSync(fd, directory, 0, directorySize, directoryOffset);

    const list = [];
    let offset = 0;
    for (let index = 0; index < entries; index += 1) {
      if (offset + 46 > directory.length) throw new ZipError("压缩包目录信息不完整。");
      if (directory.readUInt32LE(offset) !== CENTRAL_SIGNATURE) throw new ZipError("压缩包目录签名无效。");
      const versionMadeBy = directory.readUInt16LE(offset + 4);
      const flags = directory.readUInt16LE(offset + 8);
      const method = directory.readUInt16LE(offset + 10);
      const compressedSize = directory.readUInt32LE(offset + 20);
      const uncompressedSize = directory.readUInt32LE(offset + 24);
      const nameLength = directory.readUInt16LE(offset + 28);
      const extraLength = directory.readUInt16LE(offset + 30);
      const commentLength = directory.readUInt16LE(offset + 32);
      const externalAttributes = directory.readUInt32LE(offset + 38);
      const localOffset = directory.readUInt32LE(offset + 42);
      const nameBuffer = directory.subarray(offset + 46, offset + 46 + nameLength);
      if (nameBuffer.length !== nameLength) throw new ZipError("压缩包文件名读取失败。");
      const unixMode = (versionMadeBy >> 8) === 3 ? (externalAttributes >>> 16) & 0xffff : 0;
      const isDirectory = nameBuffer.toString("utf8").endsWith("/") || (externalAttributes & 0x10) !== 0 || (unixMode & 0xf000) === 0x4000;
      const isSymlink = (unixMode & 0xf000) === 0xa000;
      const name = safeEntryName(decodeName(nameBuffer, flags));
      offset += 46 + nameLength + extraLength + commentLength;

      if (!name) continue;
      if (isSymlink) throw new ZipError(`压缩包内存在符号链接（${name}），已拒绝导入。`);
      if (flags & 0x1) throw new ZipError("暂不支持加密压缩包，请移除密码后重新上传。");
      if (![0, 8].includes(method)) throw new ZipError(`压缩包使用了不支持的压缩方式（${method}）。`);
      if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff || localOffset === 0xffffffff) {
        throw new ZipError("暂不支持 ZIP64 超大压缩包，请使用标准 ZIP 格式重新压缩。");
      }
      if (isDirectory) continue;
      if (name.startsWith("__MACOSX/") || name.endsWith(".DS_Store")) continue;

      list.push({
        name,
        method,
        flags,
        compressedSize,
        uncompressedSize,
        localOffset,
      });
    }
    return list;
  } finally {
    fs.closeSync(fd);
  }
}

function pickRoot(entries) {
  const indexFiles = entries.filter(entry => /(^|\/)index\.html$/i.test(entry.name));
  if (!indexFiles.length) throw new ZipError("压缩包内未找到 index.html 入口文件。");
  indexFiles.sort((a, b) => a.name.split("/").length - b.name.split("/").length);

  const rootIndex = indexFiles.find(entry => entry.name.toLowerCase() === "index.html");
  if (rootIndex) return { prefix: "", entry: "index.html" };

  const candidate = indexFiles[0];
  const directory = candidate.name.slice(0, -"index.html".length);
  const inside = entries.every(entry => entry.name.startsWith(directory));
  if (!inside) throw new ZipError("压缩包包含多个入口目录，请只压缩单个 Unity WebGL 构建目录。");
  return { prefix: directory, entry: candidate.name.slice(directory.length) };
}

function assertUnityBuild(files) {
  const hasWasm = files.some(name => /\.wasm(\.br|\.gz)?$/i.test(name));
  const hasData = files.some(name => /\.data(\.br|\.gz)?$/i.test(name));
  const hasRuntime = files.some(name => /(\.framework\.js|\.loader\.js|unityweb)$/i.test(name));
  if (!hasWasm || !hasData || !hasRuntime) {
    throw new ZipError("目录结构不像 Unity WebGL 构建：需要包含 Build/*.wasm、*.data 与 loader/framework 文件。");
  }
}

function extractEntry(source, target, entry, maxBytes) {
  return new Promise((resolve, reject) => {
    const header = Buffer.alloc(30);
    let fd;
    try {
      fd = fs.openSync(source, "r");
      fs.readSync(fd, header, 0, 30, entry.localOffset);
    } catch (error) {
      if (fd !== undefined) fs.closeSync(fd);
      reject(error);
      return;
    }
    if (header.readUInt32LE(0) !== LOCAL_SIGNATURE) {
      fs.closeSync(fd);
      reject(new ZipError("压缩包局部文件头损坏。"));
      return;
    }
    const nameLength = header.readUInt16LE(26);
    const extraLength = header.readUInt16LE(28);
    const start = entry.localOffset + 30 + nameLength + extraLength;
    const end = start + entry.compressedSize - 1;
    fs.closeSync(fd);
    if (entry.compressedSize === 0) {
      fs.writeFileSync(target, Buffer.alloc(0));
      resolve();
      return;
    }

    const input = fs.createReadStream(source, { start, end });
    const output = fs.createWriteStream(target);
    let written = 0;
    const limit = new Transform({
      transform(chunk, encoding, callback) {
        written += chunk.length;
        if (written > maxBytes) callback(new ZipError("解压后体积超过安全上限，已中止。"));
        else callback(null, chunk);
      },
    });
    const streams = [input];
    if (entry.method === 8) streams.push(zlib.createInflateRaw());
    streams.push(limit, output);
    pipeline(...streams).then(resolve, reject);
  });
}

export async function extractUnityBuild(zipFile, destination, { maxTotalBytes = 4 * 1024 * 1024 * 1024 } = {}) {
  const entries = readZipEntries(zipFile);
  const { prefix, entry } = pickRoot(entries);
  const files = entries
    .filter(item => item.name.startsWith(prefix))
    .map(item => ({ ...item, relative: item.name.slice(prefix.length) }))
    .filter(item => item.relative);

  if (!files.length) throw new ZipError("压缩包内没有可解压的文件。");
  const seen = new Set();
  for (const file of files) {
    if (seen.has(file.relative)) throw new ZipError("压缩包内存在重复文件路径：" + file.relative);
    seen.add(file.relative);
  }
  const total = files.reduce((sum, item) => sum + item.uncompressedSize, 0);
  if (total > maxTotalBytes) {
    throw new ZipError(`解压后体积超过上限（${Math.round(maxTotalBytes / 1024 / 1024)}MB）。`);
  }
  assertUnityBuild(files.map(item => item.relative));

  fs.mkdirSync(destination, { recursive: true });
  let extracted = 0;
  for (const file of files) {
    const target = path.resolve(destination, file.relative);
    const relative = path.relative(destination, target);
    if (!relative || relative.startsWith("..") || path.isAbsolute(relative)) {
      throw new ZipError("压缩包内存在非法路径，已拒绝解压。");
    }
    fs.mkdirSync(path.dirname(target), { recursive: true });
    await extractEntry(zipFile, target, file, maxTotalBytes - extracted);
    const stat = fs.statSync(target);
    if (file.uncompressedSize && stat.size !== file.uncompressedSize) {
      throw new ZipError(`文件解压校验失败：${file.relative}`);
    }
    extracted += stat.size;
    if (extracted > maxTotalBytes) {
      throw new ZipError(`解压后体积超过上限（${Math.round(maxTotalBytes / 1024 / 1024)}MB）。`);
    }
  }

  const entryFile = path.join(destination, entry);
  if (!fs.existsSync(entryFile)) throw new ZipError("index.html 解压失败。");
  return { entry, fileCount: files.length, bytes: extracted };
}

export function directoryStats(directory) {
  let files = 0;
  let bytes = 0;
  const walk = current => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const target = path.join(current, entry.name);
      if (entry.isDirectory()) walk(target);
      else if (entry.isFile()) {
        files += 1;
        bytes += fs.statSync(target).size;
      }
    }
  };
  if (fs.existsSync(directory)) walk(directory);
  return { files, bytes };
}
