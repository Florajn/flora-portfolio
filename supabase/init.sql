-- ---------------------------------------------------------------------------
-- FLORA CMS · Supabase 数据库初始化脚本
-- 在 Supabase Dashboard → SQL Editor 中整段执行（可重复执行）。
--
-- 安全模型：
--   * 所有表启用 Row Level Security。
--   * 匿名（anon）只允许 SELECT 已发布内容、公开素材与站点设置。
--   * 不存在任何匿名写策略；写入只通过服务端 service_role（绕过 RLS）执行。
--   * admin_users / content_revisions 对匿名完全不可见。
-- ---------------------------------------------------------------------------

create extension if not exists "pgcrypto";

-- 内容主表：project / design / development 共用，业务字段存放于 data jsonb
create table if not exists public.content_items (
  id            text primary key,
  kind          text not null check (kind in ('project', 'design', 'development')),
  title         text not null,
  category      text not null default '',
  status        text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  pinned        boolean not null default false,
  sort_order    integer not null default 0,
  slug          text not null default '',
  legacy_id     text not null default '',
  data          jsonb not null default '{}'::jsonb,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now(),
  published_at  timestamptz,
  revision      integer not null default 1,
  created_by    text not null default '',
  updated_by    text not null default ''
);

create index if not exists content_items_kind_status_idx on public.content_items (kind, status, sort_order);
create index if not exists content_items_published_idx on public.content_items (status, published_at desc);

-- 历史版本（每次保存/发布前写入快照，最多保留 30 条/内容）
create table if not exists public.content_revisions (
  id          uuid primary key default gen_random_uuid(),
  content_id  text not null references public.content_items (id) on delete cascade,
  kind        text not null,
  title       text not null default '',
  snapshot    jsonb not null,
  label       text not null default '',
  actor       text not null default '',
  created_at  timestamptz not null default now()
);

create index if not exists content_revisions_content_idx on public.content_revisions (content_id, created_at desc);

-- 素材索引（实际文件存于 Cloudflare R2）
create table if not exists public.media_assets (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  object_key  text not null,
  url         text not null,
  thumb_url   text not null default '',
  size        bigint not null default 0,
  mime        text not null default '',
  folder      text not null default '',
  managed     boolean not null default true,
  hidden      boolean not null default false,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz
);

create index if not exists media_assets_created_idx on public.media_assets (created_at desc);

-- 站点设置 / 简历（key = 'settings' | 'profile'）
create table if not exists public.site_settings (
  key         text primary key,
  value       jsonb not null default '{}'::jsonb,
  updated_at  timestamptz not null default now()
);

-- 管理员账号（密码使用 scrypt 哈希，绝不明文）
create table if not exists public.admin_users (
  id             uuid primary key default gen_random_uuid(),
  email          text not null unique,
  password_hash  text not null,
  role           text not null default 'admin',
  created_at     timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.content_items     enable row level security;
alter table public.content_revisions enable row level security;
alter table public.media_assets      enable row level security;
alter table public.site_settings     enable row level security;
alter table public.admin_users       enable row level security;

drop policy if exists content_public_read on public.content_items;
create policy content_public_read on public.content_items
  for select using (status = 'published');

drop policy if exists media_public_read on public.media_assets;
create policy media_public_read on public.media_assets
  for select using (hidden = false);

drop policy if exists settings_public_read on public.site_settings;
create policy settings_public_read on public.site_settings
  for select using (key in ('settings', 'profile'));

-- content_revisions 与 admin_users 不建立任何策略：匿名/普通用户一律拒绝。
-- 服务端使用 service_role key 连接，绕过 RLS 完成写入。

-- 如需让某个 Supabase Auth 用户成为管理员，可将其写入 admin_users（密码哈希
-- 通过 `npm run hash-password -- "密码"` 生成后填入 password_hash）。
