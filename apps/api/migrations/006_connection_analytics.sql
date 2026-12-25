create table project_connection_counts (
  project_id uuid not null references projects (id) on delete cascade,
  day date not null,
  wallet text not null,
  outcome text not null check (outcome in ('connected', 'abandoned', 'failed')),
  count bigint not null default 1,
  primary key (project_id, day, wallet, outcome)
);
