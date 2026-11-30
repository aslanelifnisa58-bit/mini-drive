-- Mini Drive (BTÖ-303) — Supabase SQL Editor'de çalıştırın.
-- Not: Demo kullanıcılar ve örnek dosyalar uygulama tarafından (/api/seed) otomatik oluşturulur.

create extension if not exists "pgcrypto";

create table if not exists public.users (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  email text not null unique,
  password_hash text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.folders (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  owner_id uuid not null references public.users(id) on delete cascade,
  parent_id uuid references public.folders(id) on delete cascade,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.files (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  storage_path text not null,
  mime_type text not null,
  size_bytes bigint not null,
  owner_id uuid not null references public.users(id) on delete cascade,
  folder_id uuid references public.folders(id) on delete cascade,
  is_deleted boolean not null default false,
  deleted_at timestamptz,
  is_starred boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.shares (
  id uuid primary key default gen_random_uuid(),
  item_type text not null check (item_type in ('folder', 'file')),
  item_id uuid not null,
  owner_id uuid not null references public.users(id) on delete cascade,
  shared_with_user_id uuid not null references public.users(id) on delete cascade,
  permission text not null check (permission in ('viewer', 'editor')),
  created_at timestamptz not null default now(),
  unique (item_type, item_id, shared_with_user_id)
);

create table if not exists public.public_links (
  id uuid primary key default gen_random_uuid(),
  token text not null unique,
  item_type text not null check (item_type in ('folder', 'file')),
  item_id uuid not null,
  owner_id uuid not null references public.users(id) on delete cascade,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create index if not exists idx_folders_owner_parent on public.folders(owner_id, parent_id);
create index if not exists idx_folders_parent on public.folders(parent_id);
create index if not exists idx_files_owner_folder on public.files(owner_id, folder_id);
create index if not exists idx_files_folder on public.files(folder_id);
create index if not exists idx_shares_with on public.shares(shared_with_user_id);
create index if not exists idx_shares_item on public.shares(item_type, item_id);
create index if not exists idx_links_item on public.public_links(item_type, item_id);

-- Güvenlik: Tüm erişim sunucu tarafında service_role anahtarı ile yapılır.
-- RLS açık + hiç policy yok => anon anahtarı ile tablolara doğrudan erişim tamamen kapalıdır.
alter table public.users enable row level security;
alter table public.folders enable row level security;
alter table public.files enable row level security;
alter table public.shares enable row level security;
alter table public.public_links enable row level security;

-- Özel (private) depolama bucket'ı (public = false)
insert into storage.buckets (id, name, public)
values ('mini-drive-files', 'mini-drive-files', false)
on conflict (id) do update set public = false;

-- Sunucu (service_role) tablolara eri�ebilsin. Anon/authenticated'a YETK� VER�LMEZ.
grant usage on schema public to service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;
alter default privileges in schema public grant all on tables to service_role;
