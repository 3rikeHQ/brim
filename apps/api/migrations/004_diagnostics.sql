create table project_diagnostics (
  id bigserial primary key,
  project_id uuid not null references projects (id) on delete cascade,
  origin text not null,
  outcome text not null,
  source text not null,
  config_revision integer not null,
  created_at timestamptz not null default now()
);
create index project_diagnostics_project_idx on project_diagnostics (project_id, id desc);
