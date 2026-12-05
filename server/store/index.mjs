import { LocalStore } from "./local.mjs";
import { SupabaseStore } from "./supabase.mjs";

export async function createStore(config) {
  const store = config.dataMode === "supabase" ? new SupabaseStore(config) : new LocalStore(config);
  await store.init();
  return store;
}
