drop table transport_bindings;

create table project_transport_configs (
  project_id uuid primary key references projects (id) on delete cascade,
  walletconnect_enabled boolean not null default true,
  walletconnect_project_id text,
  revision integer not null default 1,
  updated_by text,
  updated_at timestamptz not null default now()
);
