import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { buildSeed, defaultSettings } from "../seed.mjs";

const MAX_REVISIONS = 30;

function nowIso() {
  return new Date().toISOString();
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export class LocalStore {
  constructor(config) {
    this.config = config;
    this.file = path.join(config.dataDir, "db.json");
    this.db = null;
    this.mode = "local";
  }

  async init() {
    fs.mkdirSync(this.config.dataDir, { recursive: true });
    if (fs.existsSync(this.file)) {
      this.db = JSON.parse(fs.readFileSync(this.file, "utf8"));
      this.db.settings = { ...defaultSettings(), ...(this.db.settings || {}) };
      this.db.content ||= [];
      this.db.revisions ||= [];
      this.db.media ||= [];
      this.db.adminUsers ||= [];
      this.db.profile ||= {};
      return this;
    }
    this.db = buildSeed(this.config.root);
    this.persist();
    return this;
  }

  persist() {
    const tmp = this.file + "." + process.pid + ".tmp";
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 1));
    fs.renameSync(tmp, this.file);
  }

  /* ------------------------------------------------------------------ 内容 */

  listContent({ kind, status, category, q, includeAll = false } = {}) {
    let items = this.db.content.filter(item => includeAll || item.status !== "archived" || status === "archived");
    if (kind) items = items.filter(item => item.kind === kind);
    if (status) items = items.filter(item => item.status === status);
    if (category) items = items.filter(item => item.category === category);
    if (q) {
      const keyword = String(q).toLowerCase();
      items = items.filter(item => {
        const haystack = [item.title, item.category, item.slug, item.data?.summary, item.data?.tags]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        return haystack.includes(keyword);
      });
    }
    return clone(items).sort(compareForAdmin);
  }

  listPublished({ kind, category, q } = {}) {
    let items = this.db.content.filter(item => item.status === "published");
    if (kind) items = items.filter(item => item.kind === kind);
    if (category) items = items.filter(item => item.category === category);
    if (q) {
      const keyword = String(q).toLowerCase();
      items = items.filter(item => [item.title, item.data?.summary, item.data?.tags].filter(Boolean).join(" ").toLowerCase().includes(keyword));
    }
    return clone(items).sort(compareForPublic);
  }

  getContent(id, { kind = null, includeAll = true } = {}) {
    const item = this.db.content.find(entry => entry.id === String(id) && (!kind || entry.kind === kind));
    if (!item) return null;
    if (!includeAll && item.status !== "published") return null;
    return clone(item);
  }

  createContent(payload, actor = "") {
    const stamp = nowIso();
    let id = payload.id;
    if (!id) {
      id = payload.kind === "development" ? crypto.randomUUID() : String(this.nextNumericId(payload.kind));
    }
    if (this.db.content.some(item => item.id === id && item.kind === payload.kind)) {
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
    this.db.content.push(record);
    this.persist();
    return clone(record);
  }

  nextNumericId(kind) {
    const numbers = this.db.content.filter(item => item.kind === kind && /^\d+$/.test(item.id)).map(item => Number(item.id));
    return (numbers.length ? Math.max(...numbers) : 0) + 1;
  }

  updateContent(id, payload, { actor = "", label = "保存", kind = payload.kind } = {}) {
    const item = this.db.content.find(entry => entry.id === String(id) && (!kind || entry.kind === kind));
    if (!item) return null;
    this.addRevision(item, label, actor);
    const wasPublished = item.status === "published";
    item.title = payload.title;
    item.category = payload.category;
    item.status = payload.status;
    item.pinned = payload.pinned;
    item.sortOrder = payload.sortOrder;
    item.slug = payload.slug || "";
    item.data = payload.data;
    item.updatedAt = nowIso();
    item.updatedBy = actor;
    item.revision = (item.revision || 0) + 1;
    if (payload.status === "published" && !wasPublished) item.publishedAt = item.updatedAt;
    if (payload.status !== "published") item.publishedAt = null;
    this.persist();
    return clone(item);
  }

  deleteContent(id, kind = null) {
    const index = this.db.content.findIndex(entry => entry.id === String(id) && (!kind || entry.kind === kind));
    if (index < 0) return false;
    const [removed] = this.db.content.splice(index, 1);
    this.db.revisions = this.db.revisions.filter(revision => !(revision.contentId === String(id) && (!kind || revision.kind === removed.kind)));
    this.persist();
    return true;
  }

  reorder(kind, ids) {
    const order = new Map(ids.map((id, index) => [String(id), index]));
    let changed = 0;
    for (const item of this.db.content) {
      if (item.kind !== kind || !order.has(item.id)) continue;
      item.sortOrder = order.get(item.id);
      item.updatedAt = nowIso();
      changed += 1;
    }
    if (changed) this.persist();
    return changed;
  }

  setPinned(id, pinned, actor = "", kind = null) {
    const item = this.db.content.find(entry => entry.id === String(id) && (!kind || entry.kind === kind));
    if (!item) return null;
    item.pinned = Boolean(pinned);
    item.updatedAt = nowIso();
    item.updatedBy = actor;
    this.persist();
    return clone(item);
  }

  addRevision(item, label, actor) {
    this.db.revisions.unshift({
      id: crypto.randomUUID(),
      contentId: item.id,
      kind: item.kind,
      title: item.title,
      snapshot: clone(item),
      label,
      actor,
      createdAt: nowIso(),
    });
    const list = this.db.revisions.filter(revision => revision.contentId === item.id);
    if (list.length > MAX_REVISIONS) {
      const remove = new Set(list.slice(MAX_REVISIONS).map(revision => revision.id));
      this.db.revisions = this.db.revisions.filter(revision => !remove.has(revision.id));
    }
  }

  listRevisions(contentId, kind = null) {
    return clone(this.db.revisions.filter(revision => revision.contentId === String(contentId) && (!kind || revision.kind === kind))).map(revision => ({
      id: revision.id,
      label: revision.label,
      actor: revision.actor,
      createdAt: revision.createdAt,
      title: revision.title,
      status: revision.snapshot?.status,
    }));
  }

  getRevision(contentId, revisionId, kind = null) {
    const revision = this.db.revisions.find(entry => entry.id === revisionId && entry.contentId === String(contentId) && (!kind || entry.kind === kind));
    return revision ? clone(revision) : null;
  }

  restoreRevision(contentId, revisionId, actor = "", kind = null) {
    const item = this.db.content.find(entry => entry.id === String(contentId) && (!kind || entry.kind === kind));
    const revision = this.db.revisions.find(entry => entry.id === revisionId && entry.contentId === String(contentId) && (!kind || entry.kind === kind));
    if (!item || !revision) return null;
    this.addRevision(item, "恢复历史版本", actor);
    const snapshot = revision.snapshot;
    item.title = snapshot.title;
    item.category = snapshot.category;
    item.status = item.status === "published" ? "published" : snapshot.status;
    item.pinned = snapshot.pinned;
    item.sortOrder = snapshot.sortOrder;
    item.slug = snapshot.slug;
    item.data = snapshot.data;
    item.updatedAt = nowIso();
    item.updatedBy = actor;
    item.revision = (item.revision || 0) + 1;
    if (item.status !== "published") item.publishedAt = null;
    this.persist();
    return clone(item);
  }

  /* ------------------------------------------------------------------ 素材 */

  listMedia({ q, folder, includeHidden = false } = {}) {
    let items = this.db.media.filter(item => includeHidden || !item.hidden);
    if (folder) items = items.filter(item => item.folder === folder);
    if (q) {
      const keyword = String(q).toLowerCase();
      items = items.filter(item => item.name.toLowerCase().includes(keyword));
    }
    return clone(items).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }

  getMedia(id) {
    const item = this.db.media.find(entry => entry.id === String(id));
    return item ? clone(item) : null;
  }

  addMedia(asset) {
    this.db.media.unshift(asset);
    this.persist();
    return clone(asset);
  }

  updateMedia(id, patch) {
    const item = this.db.media.find(entry => entry.id === String(id));
    if (!item) return null;
    if (typeof patch.name === "string" && patch.name.trim()) item.name = patch.name.trim().slice(0, 160);
    if (typeof patch.thumbUrl === "string") item.thumbUrl = patch.thumbUrl;
    if (typeof patch.folder === "string") item.folder = patch.folder.slice(0, 40);
    item.updatedAt = nowIso();
    this.persist();
    return clone(item);
  }

  deleteMedia(id) {
    const item = this.db.media.find(entry => entry.id === String(id));
    if (!item) return null;
    if (item.managed === false) throw Object.assign(new Error("原始站点素材不允许删除。"), { status: 400 });
    this.db.media = this.db.media.filter(entry => entry.id !== String(id));
    this.persist();
    return clone(item);
  }

  /* -------------------------------------------------------------- 简历/设置 */

  getProfile() {
    return clone(this.db.profile || {});
  }

  setProfile(profile) {
    this.db.profile = clone(profile);
    this.persist();
    return this.getProfile();
  }

  getSettings() {
    return clone({ ...defaultSettings(), ...(this.db.settings || {}) });
  }

  setSettings(settings) {
    this.db.settings = { ...this.getSettings(), ...clone(settings) };
    this.persist();
    return this.getSettings();
  }

  /* ------------------------------------------------------------------ 管理员 */

  findAdmin(email) {
    return this.db.adminUsers.find(user => user.email === String(email).toLowerCase()) || null;
  }

  ensureAdmin(email, passwordHash) {
    const normalized = String(email).toLowerCase();
    if (this.findAdmin(normalized)) return;
    this.db.adminUsers.push({
      id: crypto.randomUUID(),
      email: normalized,
      passwordHash,
      role: "admin",
      createdAt: nowIso(),
    });
    this.persist();
  }

  /* ------------------------------------------------------------------ 概览 */

  overview() {
    const counts = { project: 0, design: 0, development: 0 };
    const statuses = { draft: 0, published: 0, archived: 0 };
    for (const item of this.db.content) {
      counts[item.kind] = (counts[item.kind] || 0) + 1;
      statuses[item.status] = (statuses[item.status] || 0) + 1;
    }
    const media = this.db.media;
    return {
      mode: this.mode,
      counts,
      statuses,
      media: { count: media.length, bytes: media.reduce((sum, item) => sum + (item.size || 0), 0) },
      recent: clone(
        [...this.db.content]
          .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)))
          .slice(0, 6)
          .map(item => ({ id: item.id, kind: item.kind, title: item.title, status: item.status, updatedAt: item.updatedAt })),
      ),
      updatedAt: nowIso(),
    };
  }
}

export function compareForAdmin(a, b) {
  return (b.pinned - a.pinned) ||
    (a.sortOrder - b.sortOrder) ||
    String(b.updatedAt).localeCompare(String(a.updatedAt));
}

export function compareForPublic(a, b) {
  return (b.pinned - a.pinned) ||
    (a.sortOrder - b.sortOrder) ||
    String(b.publishedAt || b.updatedAt).localeCompare(String(a.publishedAt || a.updatedAt));
}
