import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { extractUnityBuild, readZipEntries } from "../server/zip.mjs";

function createZip(files) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;
  for (const [name, content] of Object.entries(files)) {
    const nameBuffer = Buffer.from(name, "utf8");
    const raw = Buffer.from(content);
    const compressed = zlib.deflateRawSync(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x800, 6);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(0, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(nameBuffer.length, 26);
    local.writeUInt16LE(0, 28);
    localParts.push(local, nameBuffer, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x800, 8);
    central.writeUInt16LE(8, 10);
    central.writeUInt32LE(0, 16);
    central.writeUInt32LE(compressed.length, 20);
    central.writeUInt32LE(raw.length, 24);
    central.writeUInt16LE(nameBuffer.length, 28);
    central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBuffer);
    offset += local.length + nameBuffer.length + compressed.length;
  }
  const directory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(Object.keys(files).length, 8);
  end.writeUInt16LE(Object.keys(files).length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...localParts, directory, end]);
}

function writeZip(files) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "flora-zip-test-"));
  const file = path.join(directory, "build.zip");
  fs.writeFileSync(file, createZip(files));
  return { directory, file };
}

const validBuild = {
  "index.html": "<!doctype html><canvas></canvas>",
  "Build/WebGL.loader.js": "function createUnityInstance(){}",
  "Build/WebGL.framework.js": "var Module={};",
  "Build/WebGL.wasm": Buffer.from([0, 97, 115, 109]),
  "Build/WebGL.data": Buffer.alloc(64, 1),
};

test("Unity WebGL ZIP 可识别入口并解压", async () => {
  const { directory, file } = writeZip(validBuild);
  const target = path.join(directory, "out");
  const result = await extractUnityBuild(file, target);
  assert.equal(result.entry, "index.html");
  assert.equal(result.fileCount, 5);
  assert.ok(fs.existsSync(path.join(target, "index.html")));
  assert.ok(fs.existsSync(path.join(target, "Build", "WebGL.wasm")));
  fs.rmSync(directory, { recursive: true, force: true });
});

test("单层包装目录会被自动剥离", async () => {
  const files = Object.fromEntries(Object.entries(validBuild).map(([name, value]) => ["MyGame/" + name, value]));
  const { directory, file } = writeZip(files);
  const target = path.join(directory, "out");
  const result = await extractUnityBuild(file, target);
  assert.equal(result.entry, "index.html");
  assert.ok(fs.existsSync(path.join(target, "index.html")));
  assert.ok(!fs.existsSync(path.join(target, "MyGame")));
  fs.rmSync(directory, { recursive: true, force: true });
});

test("ZIP 路径穿越被拒绝", async () => {
  const { directory, file } = writeZip({ ...validBuild, "../evil.js": "alert(1)" });
  await assert.rejects(() => extractUnityBuild(file, path.join(directory, "out")), /路径穿越|非法路径/);
  fs.rmSync(directory, { recursive: true, force: true });
});

test("缺少 index.html 或不是 Unity 构建时拒绝导入", async () => {
  const noIndex = writeZip({ "Build/WebGL.wasm": "wasm", "Build/WebGL.data": "data" });
  await assert.rejects(() => extractUnityBuild(noIndex.file, path.join(noIndex.directory, "out")), /index\.html/);
  fs.rmSync(noIndex.directory, { recursive: true, force: true });

  const notUnity = writeZip({ "index.html": "hello", "README.txt": "not a build" });
  await assert.rejects(() => extractUnityBuild(notUnity.file, path.join(notUnity.directory, "out")), /Unity WebGL/);
  fs.rmSync(notUnity.directory, { recursive: true, force: true });
});

test("压缩包内文件数量等信息可读取", () => {
  const { directory, file } = writeZip(validBuild);
  const entries = readZipEntries(file);
  assert.equal(entries.length, 5);
  assert.ok(entries.every(entry => entry.compressedSize >= 0));
  fs.rmSync(directory, { recursive: true, force: true });
});
