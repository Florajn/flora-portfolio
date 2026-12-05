import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import path from "node:path";
import { collectStaticContent, PUBLISHED_UPLOADS } from "./static-content.mjs";

function git(config, args, { index, input } = {}) {
  return new Promise((resolve, reject) => {
    const env = { ...process.env, GIT_TERMINAL_PROMPT: "0", GCM_INTERACTIVE: "Never" };
    if (index) env.GIT_INDEX_FILE = index;
    const child = execFile("git", args, { cwd: config.root, env, timeout: 120_000, windowsHide: true }, (error, stdout) => {
      if (error) {
        const advice = args[0] === "push" ? "。请检查远程分支及 GitHub 写入权限后重试" : "";
        reject(new Error("Git " + args[0] + " 失败" + advice + "。"));
      } else {
        resolve(stdout.trimEnd());
      }
    });
    child.stdin.on("error", () => {});
    child.stdin.end(input);
  });
}

async function submitSnapshot(config, store) {
  const branch = config.pagesPublishBranch;
  const branchRef = "refs/heads/" + branch;
  const remoteRef = "refs/remotes/origin/" + branch;
  await git(config, ["check-ref-format", branchRef]);
  await git(config, ["fetch", "--no-tags", "--no-write-fetch-head", "origin", "+" + branchRef + ":" + remoteRef]);
  const head = await git(config, ["rev-parse", remoteRef]);

  const { data, assets } = await collectStaticContent(store, config);
  const directory = await mkdtemp(path.join(config.dataDir, "pages-index-"));
  const index = path.join(directory, "index");
  try {
    await git(config, ["read-tree", head], { index });
    const entries = [];
    for (const [target, content] of data) {
      const hash = await git(config, ["hash-object", "-w", "--stdin"], { input: content });
      entries.push("100644 " + hash + "\t" + target + "\0");
    }
    for (const [target, source] of assets) {
      const hash = await git(config, ["hash-object", "-w", "--no-filters", "--", source]);
      entries.push("100644 " + hash + "\t" + target + "\0");
    }
    const existing = await git(config, ["ls-tree", "-r", "--name-only", "-z", head, "--", PUBLISHED_UPLOADS]);
    for (const target of existing.split("\0").filter(Boolean)) {
      if (!assets.has(target)) entries.push("0 " + "0".repeat(head.length) + "\t" + target + "\0");
    }
    await git(config, ["update-index", "-z", "--index-info"], { index, input: entries.join("") });
    const tree = await git(config, ["write-tree"], { index });
    const currentTree = await git(config, ["rev-parse", head + "^{tree}"]);
    if (tree === currentTree) return { phase: "unchanged", commit: head };
    const commit = await git(config, ["commit-tree", tree, "-p", head, "-m", "Publish FLORA CMS content"]);
    await git(config, ["push", "origin", commit + ":" + branchRef]);
    return { phase: "submitted", commit };
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

export function createPagesPublisher(config, store) {
  if (!config.pagesPublishBranch || store.mode !== "local") return null;

  let state = { phase: "idle" };
  let timer;
  let publishing = false;
  let pending = false;

  async function publish() {
    timer = undefined;
    publishing = true;
    pending = false;
    state = { phase: "publishing" };
    try {
      state = await submitSnapshot(config, store);
    } catch (error) {
      state = { phase: "failed", message: error.message };
      console.error("[pages]", error.message);
    } finally {
      publishing = false;
      if (pending) schedule();
    }
  }

  function schedule() {
    pending = true;
    if (publishing || timer) return;
    state = { phase: "queued" };
    timer = setTimeout(publish, 1200);
    timer.unref();
  }

  return { schedule, status: () => state };
}
