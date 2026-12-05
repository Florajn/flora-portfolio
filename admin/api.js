export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function request(path, options = {}) {
  const response = await fetch(path, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
  });
  let payload = null;
  try {
    payload = await response.json();
  } catch {}
  if (response.status === 401) {
    const error = new ApiError("登录状态已失效，请重新登录。", 401);
    window.dispatchEvent(new CustomEvent("cms:unauthorized"));
    throw error;
  }
  if (!response.ok || payload?.success === false) {
    throw new ApiError(payload?.error || `请求失败（${response.status}）`, response.status);
  }
  return payload;
}

export const api = {
  get: path => request(path),
  post: (path, body) => request(path, { method: "POST", body: JSON.stringify(body ?? {}) }),
  put: (path, body) => request(path, { method: "PUT", body: JSON.stringify(body ?? {}) }),
  patch: (path, body) => request(path, { method: "PATCH", body: JSON.stringify(body ?? {}) }),
  delete: path => request(path, { method: "DELETE" }),
  raw: (path, options) => request(path, options),
};
