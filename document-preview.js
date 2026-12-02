let activePreview;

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

  if (/\.pdf$/i.test(url.pathname)) {
    frame.src = url.href;
    status.replaceWith(frame);
  } else {
    renderWordDocument(url, frame, controller.signal).then(() => {
      if (!controller.signal.aborted) status.replaceWith(frame);
    }).catch(() => {
      if (!controller.signal.aborted) status.textContent = "暂时无法预览此文档，可下载原文件。";
    });
  }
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
