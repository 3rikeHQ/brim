create table project_api_keys (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  name text not null check (length(name) between 1 and 100),
  token_hash text not null unique,
  -- The last four characters, so people can tell keys apart in a list.
  hint text not null,
  created_at timestamptz not null default now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
create index project_api_keys_project_idx on project_api_keys (project_id);
create index audit_events_project_idx on audit_events (project_id, id desc);
