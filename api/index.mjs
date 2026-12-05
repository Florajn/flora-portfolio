import { getConfig } from "../server/config.mjs";
import { createApp } from "../server/app.mjs";

let appPromise;

export default async function handler(req, res) {
  const url = new URL(req.url || "/", "http://localhost");
  const rewritten = url.searchParams.get("__path");
  if (rewritten !== null) {
    const params = new URLSearchParams(url.searchParams);
    params.delete("__path");
    req.url = "/api/" + rewritten + (params.toString() ? "?" + params.toString() : "");
  }
  if (!appPromise) appPromise = createApp(getConfig());
  const { handler: handle } = await appPromise;
  return handle(req, res);
}
