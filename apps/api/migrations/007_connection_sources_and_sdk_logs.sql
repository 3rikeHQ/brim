create table project_connection_sources (
  project_id uuid not null references projects (id) on delete cascade,
  day date not null,
  device text not null check (device in ('desktop', 'mobile', 'tablet', 'webview', 'unknown')),
  country text not null check (country = '' or country ~ '^[A-Z]{2}$'),
  count bigint not null default 1,
  primary key (project_id, day, device, country)
);

create table project_connection_ips (
  id bigserial primary key,
  project_id uuid not null references projects (id) on delete cascade,
  ip inet not null,
  wallet text not null,
  outcome text not null,
  country text,
  device text not null,
  created_at timestamptz not null default now()
);
create index project_connection_ips_recent on project_connection_ips (project_id, created_at desc, id desc);
create index project_connection_ips_expiration on project_connection_ips (created_at);

create table project_sdk_logs (
  id bigserial primary key,
  project_id uuid not null references projects (id) on delete cascade,
  source text not null check (source in ('sdk', 'dashboard')),
  origin text,
  entries jsonb not null,
  created_at timestamptz not null default now()
);
create index project_sdk_logs_recent on project_sdk_logs (project_id, id desc);
create index project_sdk_logs_expiration on project_sdk_logs (created_at);
