export const SCHEMA_SQL = `
create table if not exists participants (
  id serial primary key,
  slot int unique not null,
  name text not null,
  color text not null,
  avatar_url text
);

alter table participants add column if not exists claimed_at timestamptz;
alter table participants add column if not exists profile_done boolean not null default false;
alter table participants add column if not exists accounts_done boolean not null default false;
alter table participants add column if not exists ready_at timestamptz;

create table if not exists settings (
  key text primary key,
  value jsonb not null
);

create table if not exists connections (
  id serial primary key,
  participant_id int not null references participants(id) on delete cascade,
  platform text not null,
  external_id text,
  handle text,
  avatar_url text,
  access_token text,
  refresh_token text,
  token_expires_at timestamptz,
  refresh_expires_at timestamptz,
  followers bigint,
  meta jsonb not null default '{}'::jsonb,
  status text not null default 'connected',
  last_error text,
  last_synced_at timestamptz,
  connected_at timestamptz not null default now(),
  unique (participant_id, platform)
);

create table if not exists posts (
  id serial primary key,
  participant_id int not null references participants(id) on delete cascade,
  platform text not null,
  external_id text not null,
  url text,
  caption text,
  thumbnail_url text,
  published_at timestamptz not null,
  views bigint not null default 0,
  likes bigint not null default 0,
  comments bigint not null default 0,
  is_demo boolean not null default false,
  updated_at timestamptz not null default now(),
  unique (platform, external_id)
);

create table if not exists snapshots (
  participant_id int not null references participants(id) on delete cascade,
  platform text not null,
  day text not null,
  followers bigint,
  views bigint not null default 0,
  likes bigint not null default 0,
  comments bigint not null default 0,
  is_demo boolean not null default false,
  primary key (participant_id, platform, day, is_demo)
);

`;
