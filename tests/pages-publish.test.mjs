import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { test } from "node:test";
import { createApp } from "../server/app.mjs";
import { createSessionToken, SESSION_COOKIE } from "../server/auth.mjs";
import { getConfig } from "../server/config.mjs";

test("Pages 发布、下架和重试只同步公开数据与附件", async t => {
  const workspace = fs.mkdtempSync(path.join(os.tmpdir(), "flora-pages-test-"));
  const root = path.join(workspace, "local");
  const remote = path.join(workspace, "remote.git");
  fs.mkdirSync(root);
  const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] }).trimEnd();
  const deployed = file => git("--git-dir=" + remote, "show", "main:" + file);
  const remoteHead = () => git("--git-dir=" + remote, "rev-parse", "main");
  git("init", "--bare", remote);
  git("init", "-b", "main");
  git("config", "user.name", "CMS Test");
  git("config", "user.email", "test@example.com");
  fs.writeFileSync(path.join(root, "index.html"), "original site");
  git("add", "index.html");
  git("commit", "-m", "init");
  git("remote", "add", "origin", remote);
  git("push", "origin", "main");
  const localHead = git("rev-parse", "HEAD");
  fs.writeFileSync(path.join(root, "index.html"), "unrelated local edit");
  git("add", "index.html");
  fs.writeFileSync(path.join(root, ".env"), "SECRET=must-not-publish");

  const config = {
    ...getConfig({
      DATA_MODE: "local",
      DATA_DIR: path.join(root, ".data"),
      SITE_URL: "http://localhost:4173",
      SESSION_SECRET: "test-secret-0123456789abcdef0123456789abcdef",
      PAGES_PUBLISH_BRANCH: "main",
    }),
    root,
  };
  const { handler } = await createApp(config);
  const server = http.createServer(handler);
  await new Promise(resolve => server.listen(0, "127.0.0.1", resolve));
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    fs.rmSync(workspace, { recursive: true, force: true });
  });
  const base = "http://127.0.0.1:" + server.address().port;
  const cookie = SESSION_COOKIE + "=" + createSessionToken(config.sessionSecret, 60);
  const uploadDir = path.join(root, "uploads", "cms");
  const sample = "样例(1).pdf";
  const publicFile = "uploads/cms-published/" + sample;
  const localUrl = "/uploads/cms/" + encodeURIComponent(sample);
  fs.writeFileSync(path.join(uploadDir, sample), "public attachment");
  fs.writeFileSync(path.join(uploadDir, "draft.pdf"), "private attachment");

  async function admin(endpoint, method = "GET", payload) {
    const response = await fetch(base + "/api/admin/" + endpoint, {
      method,
      headers: { Cookie: cookie, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    assert.ok(response.ok, await response.clone().text());
    return (await response.json()).data;
  }

  async function waitForPublish(phase) {
    for (let attempt = 0; attempt < 120; attempt += 1) {
      const state = await admin("pages-sync");
      if (!["queued", "publishing"].includes(state.phase)) {
        assert.equal(state.phase, phase, state.message);
        return state;
      }
      await sleep(100);
    }
    assert.fail("Pages 出站提交超时。");
  }

  assert.equal((await fetch(base + "/api/admin/pages-sync")).status, 401);
  assert.equal((await fetch(base + "/api/admin/pages-sync", { method: "POST", headers: { Cookie: cookie, Origin: "https://other.example" } })).status, 403);
  await waitForPublish("submitted");
  const baseline = remoteHead();
  const data = { title: "同步演练", category: "art-workflow", status: "completed", summary: "测试公开导出。" };
  const draft = await admin("content", "POST", {
    kind: "development",
    data: { ...data, title: "仅限后台", attachments: [{ url: "/uploads/cms/draft.pdf" }] },
  });
  await admin("pages-sync", "POST");
  await waitForPublish("unchanged");
  assert.equal(remoteHead(), baseline);
  assert.deepEqual(JSON.parse(deployed("data/development.json")), []);

  const article = await admin("content", "POST", {
    kind: "development",
    data: {
      ...data,
      attachments: [{ url: localUrl }],
      workflow: "查看 [示例](" + localUrl + ") 或访问 https://external.example/uploads/cms/kept.pdf",
    },
  });
  await admin("content/" + article.id + "/publish?kind=development", "POST");
  await waitForPublish("submitted");
  let exported = JSON.parse(deployed("data/development.json"));
  assert.deepEqual(exported.map(item => item.id), [article.id]);
  assert.equal(exported[0].attachments[0].url, "/uploads/cms-published/" + encodeURIComponent(sample));
  assert.match(exported[0].workflow, /cms-published\/[^ ]+\) 或访问 https:\/\/external\.example\/uploads\/cms\/kept\.pdf$/);
  assert.equal(deployed(publicFile), "public attachment");
  const remoteFiles = git("--git-dir=" + remote, "ls-tree", "-r", "--name-only", "main");
  assert.doesNotMatch(remoteFiles, /\.env|\.data|draft\.pdf|uploads\/cms\//);
  assert.equal(deployed("index.html"), "original site");
  assert.equal(git("rev-parse", "HEAD"), localHead);
  assert.equal(git("show", ":index.html"), "unrelated local edit");
  assert.equal((await admin("content/" + draft.id + "?kind=development")).status, "draft");

  await admin("content/" + article.id + "?kind=development", "PUT", {
    data: { title: "已更新", attachments: [{ url: "/uploads/cms/later.pdf" }] },
  });
  const stableCommit = remoteHead();
  const failed = await waitForPublish("failed");
  assert.match(failed.message, /later\.pdf/);
  assert.equal(remoteHead(), stableCommit);
  assert.equal(JSON.parse(deployed("data/development.json"))[0].title, data.title);
  fs.writeFileSync(path.join(uploadDir, "later.pdf"), "replacement");
  await admin("pages-sync", "POST");
  await waitForPublish("submitted");
  exported = JSON.parse(deployed("data/development.json"));
  assert.equal(exported[0].title, "已更新");

  await admin("content/" + article.id + "/unpublish?kind=development", "POST");
  await waitForPublish("submitted");
  assert.deepEqual(JSON.parse(deployed("data/development.json")), []);
  assert.equal(git("--git-dir=" + remote, "ls-tree", "-r", "--name-only", "main", "--", "uploads/cms-published/"), "");
  assert.ok(fs.existsSync(path.join(uploadDir, sample)));
});
