import { LocalStorage } from "./local.mjs";
import { R2Storage } from "./r2.mjs";

export function createStorage(config) {
  return config.r2Enabled ? new R2Storage(config) : new LocalStorage(config);
}
