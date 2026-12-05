/**
 * 附件“预览”交互
 * docx / pdf 复用站内文档预览弹窗（document-preview.js）；
 * 跨域地址或不支持预览的格式回退为新窗口打开，保证“预览”始终有响应。
 */

let previewModule;

function loadPreviewModule() {
  previewModule ||= import("../document-preview.js?v=doc-preview-3").catch(error => {
    previewModule = undefined;
    throw error;
  });
  return previewModule;
}

async function openPreview(url, name) {
  try {
    const { openDocumentPreview } = await loadPreviewModule();
    openDocumentPreview(url, name || url);
  } catch {
    window.open(url, "_blank", "noopener");
  }
}

export function previewAttachment(url, name) {
  if (!url) return;
  return openPreview(url, name);
}

// 声明式绑定：任何带 data-preview-url 的链接都会被接管，避免各页面重复写事件。
if (typeof document !== "undefined") {
  function warmPreview(event) {
    const link = event.target instanceof Element ? event.target.closest("a[data-preview-url]") : null;
    if (!link || navigator.connection?.saveData) return;
    try {
      const url = new URL(link.dataset.previewUrl, location.href);
      if (url.origin === location.origin && /\.docx$/i.test(url.pathname)) {
        void loadPreviewModule().then(module => module.warmDocumentPreview(url.href)).catch(() => {});
      }
    } catch {}
  }
  document.addEventListener("pointerover", warmPreview);
  document.addEventListener("focusin", warmPreview);
  document.addEventListener("click", event => {
    const target = event.target instanceof Element ? event.target.closest("a[data-preview-url]") : null;
    if (!target || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void openPreview(target.dataset.previewUrl, target.dataset.previewName);
  });
}
