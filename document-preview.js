let activePreview;

const preparedPreviews = {
  "/uploads/1700e4ae-mxa3m5em-ffbb4e62-DeepSeek_NPC自由对话系统技术文档.docx": "cms-3768d3b909c76b2135.html",
  "/uploads/1b51a568-mxa1m5tz-1a61c132-沙漠科研营地_场景资产工作流.docx": "cms-6a6e6fab496fa4dfb9.html",
  "/uploads/cms-published/mxa5htwf-be4ffbd3-Unity房车载具控制与交互系统技术文档.docx": "cms-7a5075df7c8f845eae.html",
  "/uploads/ec20bd3d-mxa3o69r-a9d73406-用astra_blender实现房车搭建.docx": "cms-28ea4c00500305bb06.html",
  "/uploads/1795955078273-今日宜远行_游戏策划设计文档.docx": "1795955078273-46a133368a.html",
  "/uploads/1795964656501-烽火邮局游戏设计说明.docx": "1795964656501-98a44c11a6.html",
  "/uploads/1796173134127-动物庄园：私藏.docx": "1796173134127-8527b38562.html",
  "/uploads/1796100947025-动物庄园：私藏.docx": "1796173134127-8527b38562.html",
  "/uploads/1796130272527-逃离塔科夫_游戏深度拆解.docx": "1796130272527-1e1fd1be15.html",
  "/uploads/1796130277553-逃离塔科夫_游戏策划视角专项分析_独立文档.docx": "1796130277553-3db91879ca.html",
  "/uploads/1796133266057-三角洲行动_游戏深度拆解.docx": "1796133266057-e8eca63658.html",
  "/uploads/1796133273697-三角洲行动_游戏策划视角专项分析_独立文档.docx": "1796133273697-459465fc71.html",
  "/uploads/1796134154200-搜打撤玩法专项研究.docx": "1796134154200-fab670b433.html",
  "/uploads/1796134407432-开放世界弱引导设计专项研究.docx": "1796134407432-cf771d9fee.html",
  "/uploads/1796136261093-房车搭建技术研究_Astra与Blender工作流.docx": "1796136261093-73905d37f4.html",
  "/uploads/1796192449815-星露谷游戏拆解.docx": "1796192449815-394314434b.html",
  "/uploads/1796192455071-星露谷物语_游戏策划专项分析.docx": "1796192455071-105737e169.html"
};

const previewCache = new Map();
const PREVIEW_CACHE_PREFIX = "flora:doc-preview:";
const PREVIEW_TIMEOUT = 5500;

function readCachedPreview(filename) {
  try {
    return sessionStorage.getItem(PREVIEW_CACHE_PREFIX + filename) || "";
  } catch {
    return "";
  }
}

function writeCachedPreview(filename, html) {
  // 预生成预览约 200KB，只缓存最近的几份，避免超出 sessionStorage 配额。
  if (!html || html.length > 400_000) return;
  try {
    sessionStorage.setItem(PREVIEW_CACHE_PREFIX + filename, html);
  } catch {
    try {
      sessionStorage.removeItem(PREVIEW_CACHE_PREFIX + filename);
    } catch {}
  }
}

export function warmDocumentPreview(documentUrl) {
  const url = new URL(documentUrl, location.href);
  const prepared = preparedPreviews[decodeURI(url.pathname)];
  if (url.origin === location.origin && prepared) {
    void fetchPreparedPreview(prepared).catch(() => {});
  }
}

function fetchPreparedPreview(filename) {
  if (previewCache.has(filename)) return previewCache.get(filename);
  const cached = readCachedPreview(filename);
  if (cached) {
    const ready = Promise.resolve(cached);
    previewCache.set(filename, ready);
    return ready;
  }
  const request = (async () => {
    let lastError;
    // 网络抖动时自动重试一次，避免偶发失败直接提示“无法预览”。
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), PREVIEW_TIMEOUT);
      try {
        const response = await fetch(`/document-previews/${filename}`, { signal: controller.signal });
        if (response.status === 404) break;
        if (!response.ok) throw new Error("Unable to load the prepared preview");
        const html = await response.text();
        writeCachedPreview(filename, html);
        return html;
      } catch (error) {
        lastError = error;
      } finally {
        clearTimeout(timeout);
      }
    }
    throw lastError || new Error("Unable to load the prepared preview");
  })();
  request.catch(() => {
    if (previewCache.get(filename) === request) previewCache.delete(filename);
  });
  if (previewCache.size >= 4) previewCache.delete(previewCache.keys().next().value);
  previewCache.set(filename, request);
  return request;
}

export function openDocumentPreview(documentUrl, name) {
  activePreview?.close();
  const url = new URL(documentUrl, location.href);
  if (url.origin !== location.origin) throw new Error("External document");

  const dialog = document.createElement("dialog");
  dialog.className = "document-preview";
  dialog.setAttribute("aria-label", "文档预览");
  dialog.innerHTML = '<header><h2></h2><a download>下载原文件</a><form method="dialog"><button autofocus>关闭</button></form></header><p role="status">正在加载文档预览…</p>';
  dialog.querySelector("h2").textContent = name;
  dialog.querySelector("a").href = url.href;
  const status = dialog.querySelector("[role=status]");
  const frame = document.createElement("iframe");
  frame.title = name;
  const controller = new AbortController();
  const close = () => dialog.close();
  window.addEventListener("hashchange", close, { signal: controller.signal });
  dialog.addEventListener("close", () => {
    controller.abort();
    dialog.remove();
    if (activePreview === dialog) activePreview = undefined;
  }, { once: true });
  document.body.append(dialog);
  dialog.showModal();
  activePreview = dialog;
  frame.addEventListener("load", () => {
    if (!controller.signal.aborted && dialog.open) window.dispatchEvent(new CustomEvent("flora:analytics", {
      detail: { kind: "document_read", subject: url.pathname.match(/\/(\d+)-/)?.[1] || "" },
    }));
  }, { once: true });

  if (/\.pdf$/i.test(url.pathname)) {
    frame.src = url.href;
    status.replaceWith(frame);
  } else {
    const prepared = preparedPreviews[decodeURI(url.pathname)];
    const timeout = setTimeout(() => {
      controller.abort();
      status.textContent = "预览加载超时，可重新打开或下载原文件。";
    }, 25000);
    const load = prepared
      ? loadPreparedPreview(prepared, frame, controller.signal).catch(() => {
        controller.signal.throwIfAborted();
        return renderWordDocument(url, frame, controller.signal);
      })
      : renderWordDocument(url, frame, controller.signal);
    load.then(() => {
      if (!controller.signal.aborted) status.replaceWith(frame);
    }).catch(() => {
      if (!controller.signal.aborted) status.textContent = "暂时无法预览此文档，可下载原文件。";
    }).finally(() => clearTimeout(timeout));
    dialog.addEventListener("close", () => clearTimeout(timeout), { once: true });
  }
}

async function loadPreparedPreview(filename, frame, signal) {
  const html = await fetchPreparedPreview(filename);
  signal.throwIfAborted();
  frame.setAttribute("sandbox", "");
  frame.srcdoc = html.replace("__PREVIEW_ASSET_ORIGIN__", location.origin);
}

async function renderWordDocument(url, frame, signal) {
  const [{ renderAsync }, response] = await Promise.all([
    import("./vendor/docx-preview.bundle.js"),
    fetch(url, { signal }),
  ]);
  if (!response.ok) throw new Error("Unable to load the document");
  const content = await response.arrayBuffer();
  signal.throwIfAborted();
  const body = document.createElement("div");
  const styles = document.createElement("div");
  await renderAsync(content, body, styles, {
    ignoreWidth: true,
    ignoreHeight: true,
    useBase64URL: true,
    renderAltChunks: false,
  });
  signal.throwIfAborted();
  frame.setAttribute("sandbox", "");
  frame.srcdoc = '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; font-src data:; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'">' +
    styles.innerHTML + '<style>body{margin:0}.docx-wrapper{padding:12px!important}.docx-wrapper>section.docx{width:min(100%,54rem);box-sizing:border-box;margin-inline:auto;overflow-wrap:anywhere}.docx img{max-width:100%;height:auto}@media(max-width:600px){.docx-wrapper>section.docx{padding:18px!important}}</style></head><body>' +
    body.innerHTML + '</body></html>';
}
