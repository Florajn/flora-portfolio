import { api } from "./api.js";

function putWithProgress(url, blob, onProgress, needEtag = false) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", url);
    xhr.upload.onprogress = event => {
      if (event.lengthComputable && onProgress) onProgress(event.loaded / event.total);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        resolve(needEtag ? xhr.getResponseHeader("etag") : null);
      } else {
        reject(new Error("上传失败（" + xhr.status + "）"));
      }
    };
    xhr.onerror = () => reject(new Error("网络中断，上传失败。"));
    xhr.onabort = () => reject(new Error("上传已取消。"));
    xhr.send(blob);
  });
}

async function makeThumbnail(file, max = 480) {
  let bitmap;
  try {
    bitmap = await createImageBitmap(file);
  } catch {
    return null;
  }
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", 0.82));
  return blob;
}

export async function uploadFile(file, { onProgress, hidden = false, prefix = "cms" } = {}) {
  const init = await api.post("/api/admin/media/init", {
    name: file.name,
    size: file.size,
    mime: file.type,
    hidden,
    prefix,
  });
  const plan = init.data;
  const parts = [];
  let asset;
  try {
    if (plan.mode === "single") {
      await putWithProgress(plan.uploadUrl, file, progress => onProgress?.(progress * 0.9));
    } else {
      for (let index = 0; index < plan.partCount; index += 1) {
        const start = index * plan.partSize;
        const end = Math.min(file.size, start + plan.partSize);
        const blob = file.slice(start, end);
        const url = plan.partUrls[index].url;
        const etag = await putWithProgress(url, blob, progress => {
          onProgress?.(((index + progress) / plan.partCount) * 0.9);
        }, true);
        parts.push({ number: index + 1, etag: etag || `"part-${index + 1}"` });
      }
    }
    const completed = await api.post(`/api/admin/media/uploads/${plan.uploadId}/complete`, { parts });
    asset = completed.data;
  } catch (error) {
    await api.delete(`/api/admin/media/uploads/${plan.uploadId}`).catch(() => {});
    throw error;
  }
  onProgress?.(0.95);

  if (!hidden && /^image\/(png|jpe?g|webp|gif)$/i.test(file.type)) {
    try {
      const thumb = await makeThumbnail(file);
      if (thumb) {
        const thumbFile = new File([thumb], "thumb-" + file.name.replace(/\.\w+$/, "") + ".webp", { type: "image/webp" });
        const thumbAsset = await uploadFile(thumbFile, { hidden: true, prefix: "thumbs" });
        const patched = await api.patch(`/api/admin/media/${asset.id}`, { thumbUrl: thumbAsset.url });
        asset = patched.data;
      }
    } catch (error) {
      console.warn("缩略图生成失败：", error.message);
    }
  }
  onProgress?.(1);
  return asset;
}

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

export async function uploadFiles(files, { onState, prefix = "cms", hidden = false } = {}) {
  const results = [];
  for (const file of files) {
    const state = { file, name: file.name, size: file.size, progress: 0, status: "uploading", asset: null, error: "" };
    const report = () => onState?.({ ...state });
    report();
    for (let attempt = 0; attempt < 3; attempt += 1) {
      try {
        const asset = await uploadFile(file, {
          prefix,
          hidden,
          onProgress: progress => {
            state.progress = progress;
            report();
          },
        });
        state.asset = asset;
        state.status = "done";
        state.progress = 1;
        report();
        break;
      } catch (error) {
        if (attempt === 2) {
          state.status = "failed";
          state.error = error.message;
          report();
        } else {
          state.status = "retrying";
          report();
          await sleep(600 * (attempt + 1));
          state.status = "uploading";
          state.progress = 0;
          report();
        }
      }
    }
    results.push(state);
  }
  return results;
}
