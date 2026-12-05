import crypto from "node:crypto";
import { defaultSettings } from "../seed.mjs";
import { compareForAdmin, compareForPublic } from "./local.mjs";

const MAX_REVISIONS = 30;

function nowIso() {
  return new Date().toISOString();
}

function rowToContent(row) {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    category: row.category,
    status: row.status,
    pinned: Boolean(row.pinned),
    sortOrder: Number(row.sort_order) || 0,
    slug: row.slug || "",
    legacyId: row.legacy_id || "",
    data: row.data,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    publishedAt: row.published_at,
    revision: Number(row.revision) || 1,
    createdBy: row.created_by || "",
    updatedBy: row.updated_by || "",
  };
}

function contentToRow(record) {
  return {
    id: record.id,
    kind: record.kind,
    title: record.title,
    category: record.category,
    status: record.status,
    pinned: Boolean(record.pinned),
    sort_order: record.sortOrder || 0,
    slug: record.slug || "",
    legacy_id: record.legacyId || "",
    data: record.data,
    created_at: record.createdAt,
    updated_at: record.updatedAt,
    published_at: record.publishedAt,
    revision: record.revision || 1,
    created_by: record.createdBy || "",
    updated_by: record.updatedBy || "",
  };
}

function rowToMedia(row) {
  return {
    id: row.id,
    name: row.name,
    objectKey: row.object_key,
    url: row.url,
    thumbUrl: row.thumb_url || "",
    size: Number(row.size) || 0,
    mime: row.mime || "",
    folder: row.folder || "",
    managed: row.managed !== false,
    hidden: Boolean(row.hidden),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mediaToRow(asset) {
  return {
    id: asset.id,
    name: asset.name,
    object_key: asset.objectKey,
    url: asset.url,
    thumb_url: asset.thumbUrl || "",
    size: asset.size || 0,
    mime: asset.mime || "",
    folder: asset.folder || "",
    managed: asset.managed !== false,
    hidden: Boolean(asset.hidden),
    created_at: asset.createdAt,
    updated_at: asset.updatedAt || null,
  };
}

export class SupabaseStore {
  constructor(config) {
    this.config = config;
    this.url = config.supabase.url + "/rest/v1";
    this.key = config.supabase.serviceKey;
    this.mode = "supabase";
  }

  async request(path, { method = "GET", body, headers = {}, prefer } = {}) {
    const response = await fetch(this.url + path, {
      method,
      headers: {
        apikey: this.key,
        Authorization: "Bearer " + this.key,
        "Content-Type": "application/json",
        ...(prefer ? { Prefer: prefer } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (!response.ok) {
      let detail = "";
      try {
        detail = (await response.json())?.message || "";
      } catch {}
      throw Object.assign(new Error("Supabase 请求失败：" + (detail || response.status)), { status: 502 });
    }
    if (response.status === 204) return null;
    const text = await response.text();
    return text ? JSON.parse(text) : null;
  }

  async init() {
    await this.request("/content_items?select=id&limit=1");
    return this;
  }

  /* ------------------------------------------------------------------ 内容 */

  async allContent(kind) {
    const query = "/content_items?select=*&order=pinned.desc,sort_order.asc,updated_at.desc" + (kind ? `&kind=eq.${encodeURIComponent(kind)}` : "");
    const rows = await this.request(query);
    return (rows || []).map(rowToContent);
  }

  async listContent({ kind, status, category, q, includeAll = false } = {}) {
    let items = await this.allContent(kind);
    items = items.filter(item => includeAll || item.status !== "archived" || status === "archived");
    if (status) items = items.filter(item => item.status === status);
    if (category) items = items.filter(item => item.category === category);
    if (q) {
      const keyword = String(q).toLowerCase();
      items = items.filter(item =>
        [item.title, item.category, item.slug, item.data?.summary, item.data?.tags].filter(Boolean).join(" ").toLowerCase().includes(keyword),
      );
    }
    return items.sort(compareForAdmin);
  }

  async listPublished({ kind, category, q } = {}) {
    let items = await this.allContent(kind);
    items = items.filter(item => item.status === "published");
    if (category) items = items.filter(item => item.category === category);
    if (q) {
      const keyword = String(q).toLowerCase();
      items = items.filter(item => [item.title, item.data?.summary, item.data?.tags].filter(Boolean).join(" ").toLowerCase().includes(keyword));
    }
    return items.sort(compareForPublic);
  }

  async getContent(id, { kind = null, includeAll = true } = {}) {
    const rows = await this.request(`/content_items?id=eq.${encodeURIComponent(id)}${kind ? "&kind=eq." + encodeURIComponent(kind) : ""}&select=*&limit=1`);
    if (!rows?.length) return null;
    const item = rowToContent(rows[0]);
    if (!includeAll && item.status !== "published") return null;
    return item;
  }

  async nextNumericId(kind) {
    const rows = await this.request(`/content_items?kind=eq.${encodeURIComponent(kind)}&select=id`);
    const numbers = (rows || []).map(row => Number(row.id)).filter(value => Number.isFinite(value));
    return (numbers.length ? Math.max(...numbers) : 0) + 1;
  }

  async createContent(payload, actor = "") {
    const stamp = nowIso();
    let id = payload.id;
    if (!id) id = payload.kind === "development" ? crypto.randomUUID() : String(await this.nextNumericId(payload.kind));
    if (await this.getContent(id, { kind: payload.kind })) {
      throw Object.assign(new Error("内容 ID 已存在。"), { status: 409 });
    }
    const record = {
      id,
      kind: payload.kind,
      title: payload.title,
      category: payload.category,
      status: payload.status,
      pinned: payload.pinned,
      sortOrder: payload.sortOrder,
      slug: payload.slug || "",
      legacyId: "",
      data: payload.data,
      createdAt: stamp,
      updatedAt: stamp,
      publishedAt: payload.status === "published" ? stamp : null,
      revision: 1,
      createdBy: actor,
      updatedBy: actor,
    };
    const rows = await this.request("/content_items", { method: "POST", body: contentToRow(record), prefer: "return=representation" });
    return rowToContent(rows[0]);
  }

  async updateContent(id, payload, { actor = "", label = "保存", kind = payload.kind } = {}) {
    const current = await this.getContent(id, { kind });
    if (!current) return null;
    await this.addRevision(current, label, actor);
    const wasPublished = current.status === "published";
    const stamp = nowIso();
    current.title = payload.title;
    current.category = payload.category;
    current.status = payload.status;
    current.pinned = payload.pinned;
    current.sortOrder = payload.sortOrder;
    current.slug = payload.slug || "";
    current.data = payload.data;
    current.updatedAt = stamp;
    current.updatedBy = actor;
    current.revision += 1;
    if (payload.status === "published" && !wasPublished) current.publishedAt = stamp;
    if (payload.status !== "published") current.publishedAt = null;
    const rows = await this.request(`/content_items?id=eq.${encodeURIComponent(id)}${kind ? "&kind=eq." + encodeURIComponent(kind) : ""}`, {
      method: "PATCH",
      body: contentToRow(current),
      prefer: "return=representation",
    });
    return rows?.length ? rowToContent(rows[0]) : current;
  }

  async deleteContent(id, kind = null) {
    const rows = await this.request(`/content_items?id=eq.${encodeURIComponent(id)}${kind ? "&kind=eq." + encodeURIComponent(kind) : ""}`, {
      method: "DELETE",
      prefer: "return=representation",
    });
    await this.request(`/content_revisions?content_id=eq.${encodeURIComponent(id)}${kind ? "&kind=eq." + encodeURIComponent(kind) : ""}`, { method: "DELETE" });
    return Boolean(rows?.length);
  }

  async reorder(kind, ids) {
    let changed = 0;
    for (const [index, id] of ids.entries()) {
      await this.request(`/content_items?id=eq.${encodeURIComponent(id)}&kind=eq.${encodeURIComponent(kind)}`, {
        method: "PATCH",
        body: { sort_order: index, updated_at: nowIso() },
      });
      changed += 1;
    }
    return changed;
  }

  async setPinned(id, pinned, actor = "", kind = null) {
    const rows = await this.request(`/content_items?id=eq.${encodeURIComponent(id)}${kind ? "&kind=eq." + encodeURIComponent(kind) : ""}`, {
      method: "PATCH",
      body: { pinned: Boolean(pinned), updated_at: nowIso(), updated_by: actor },
      prefer: "return=representation",
    });
    return rows?.length ? rowToContent(rows[0]) : null;
  }

  async addRevision(item, label, actor) {
    await this.request("/content_revisions", {
      method: "POST",
      body: {
        id: crypto.randomUUID(),
        content_id: item.id,
        kind: item.kind,
        title: item.title,
        snapshot: item,
        label,
        actor,
        created_at: nowIso(),
      },
    });
    const rows = await this.request(
      `/content_revisions?content_id=eq.${encodeURIComponent(item.id)}&select=id&order=created_at.desc&offset=${MAX_REVISIONS}`,
    );
    if (rows?.length) {
      const ids = rows.map(row => row.id).join(",");
      await this.request(`/content_revisions?id=in.(${ids})`, { method: "DELETE" });
    }
  }

  async listRevisions(contentId, kind = null) {
    const rows = await this.request(
      `/content_revisions?content_id=eq.${encodeURIComponent(contentId)}${kind ? "&kind=eq." + encodeURIComponent(kind) : ""}&select=id,label,actor,created_at,title,snapshot&order=created_at.desc&limit=50`,
    );
    return (rows || []).map(row => ({
      id: row.id,
      label: row.label,
      actor: row.actor,
      createdAt: row.created_at,
      title: row.title,
      status: row.snapshot?.status,
    }));
  }

  async getRevision(contentId, revisionId, kind = null) {
    const rows = await this.request(
      `/content_revisions?id=eq.${encodeURIComponent(revisionId)}&content_id=eq.${encodeURIComponent(contentId)}${kind ? "&kind=eq." + encodeURIComponent(kind) : ""}&select=*&limit=1`,
    );
    if (!rows?.length) return null;
    return { ...rows[0], snapshot: rows[0].snapshot };
  }

  async restoreRevision(contentId, revisionId, actor = "", kind = null) {
    const item = await this.getContent(contentId, { kind });
    const revision = await this.getRevision(contentId, revisionId, kind);
    if (!item || !revision) return null;
    await this.addRevision(item, "恢复历史版本", actor);
    const snapshot = revision.snapshot;
    const payload = {
      title: snapshot.title,
      category: snapshot.category,
      status: item.status === "published" ? "published" : snapshot.status,
      pinned: snapshot.pinned,
      sortOrder: snapshot.sortOrder,
      slug: snapshot.slug,
      data: snapshot.data,
    };
    const rows = await this.request(`/content_items?id=eq.${encodeURIComponent(contentId)}${kind ? "&kind=eq." + encodeURIComponent(kind) : ""}`, {
      method: "PATCH",
      body: {
        title: payload.title,
        category: payload.category,
        status: payload.status,
        pinned: Boolean(payload.pinned),
        sort_order: payload.sortOrder,
        slug: payload.slug || "",
        data: payload.data,
        updated_at: nowIso(),
        updated_by: actor,
        revision: item.revision + 1,
        published_at: payload.status === "published" ? item.publishedAt || nowIso() : null,
      },
      prefer: "return=representation",
    });
    return rows?.length ? rowToContent(rows[0]) : null;
  }

  /* ------------------------------------------------------------------ 素材 */

  async listMedia({ q, folder, includeHidden = false } = {}) {
    const params = ["select=*", "order=created_at.desc"];
    if (!includeHidden) params.push("hidden=eq.false");
    if (folder) params.push("folder=eq." + encodeURIComponent(folder));
    const rows = await this.request("/media_assets?" + params.join("&"));
    let items = (rows || []).map(rowToMedia);
    if (q) {
      const keyword = String(q).toLowerCase();
      items = items.filter(item => item.name.toLowerCase().includes(keyword));
    }
    return items;
  }

  async getMedia(id) {
    const rows = await this.request(`/media_assets?id=eq.${encodeURIComponent(id)}&select=*&limit=1`);
    return rows?.length ? rowToMedia(rows[0]) : null;
  }

  async addMedia(asset) {
    const rows = await this.request("/media_assets", { method: "POST", body: mediaToRow(asset), prefer: "return=representation" });
    return rows?.length ? rowToMedia(rows[0]) : asset;
  }

  async updateMedia(id, patch) {
    const body = {};
    if (typeof patch.name === "string" && patch.name.trim()) body.name = patch.name.trim().slice(0, 160);
    if (typeof patch.thumbUrl === "string") body.thumb_url = patch.thumbUrl;
    if (typeof patch.folder === "string") body.folder = patch.folder.slice(0, 40);
    body.updated_at = nowIso();
    const rows = await this.request(`/media_assets?id=eq.${encodeURIComponent(id)}`, {
      method: "PATCH",
      body,
      prefer: "return=representation",
    });
    return rows?.length ? rowToMedia(rows[0]) : null;
  }

  async deleteMedia(id) {
    const item = await this.getMedia(id);
    if (!item) return null;
    if (item.managed === false) throw Object.assign(new Error("原始站点素材不允许删除。"), { status: 400 });
    await this.request(`/media_assets?id=eq.${encodeURIComponent(id)}`, { method: "DELETE" });
    return item;
  }

  /* -------------------------------------------------------------- 简历/设置 */

  async readSetting(key, fallback) {
    const rows = await this.request(`/site_settings?key=eq.${encodeURIComponent(key)}&select=value&limit=1`);
    return rows?.length ? rows[0].value : fallback;
  }

  async writeSetting(key, value) {
    await this.request("/site_settings", {
      method: "POST",
      body: { key, value, updated_at: nowIso() },
      prefer: "resolution=merge-duplicates,return=minimal",
    });
  }

  async getProfile() {
    return (await this.readSetting("profile", {})) || {};
  }

  async setProfile(profile) {
    await this.writeSetting("profile", profile);
    return profile;
  }

  async getSettings() {
    return { ...defaultSettings(), ...((await this.readSetting("settings", {})) || {}) };
  }

  async setSettings(settings) {
    const merged = { ...(await this.getSettings()), ...settings };
    await this.writeSetting("settings", merged);
    return merged;
  }

  /* ------------------------------------------------------------------ 管理员 */

  async findAdmin(email) {
    const rows = await this.request(`/admin_users?email=eq.${encodeURIComponent(String(email).toLowerCase())}&select=*&limit=1`);
    if (!rows?.length) return null;
    return {
      id: rows[0].id,
      email: rows[0].email,
      passwordHash: rows[0].password_hash,
      role: rows[0].role,
      createdAt: rows[0].created_at,
    };
  }

  async ensureAdmin(email, passwordHash) {
    const normalized = String(email).toLowerCase();
    if (await this.findAdmin(normalized)) return;
    await this.request("/admin_users", {
      method: "POST",
      body: {
        id: crypto.randomUUID(),
        email: normalized,
        password_hash: passwordHash,
        role: "admin",
        created_at: nowIso(),
      },
    });
  }

  /* ------------------------------------------------------------------ 概览 */

  async overview() {
    const items = await this.allContent();
    const counts = { project: 0, design: 0, development: 0 };
    const statuses = { draft: 0, published: 0, archived: 0 };
    for (const item of items) {
      counts[item.kind] = (counts[item.kind] || 0) + 1;
      statuses[item.status] = (statuses[item.status] || 0) + 1;
    }
    const mediaRows = await this.request("/media_assets?select=size");
    const bytes = (mediaRows || []).reduce((sum, row) => sum + (Number(row.size) || 0), 0);
    return {
      mode: this.mode,
      counts,
      statuses,
      media: { count: mediaRows?.length || 0, bytes },
      recent: items
        .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
        .slice(0, 6)
        .map(item => ({ id: item.id, kind: item.kind, title: item.title, status: item.status, updatedAt: item.updatedAt })),
      updatedAt: nowIso(),
    };
  }
}
