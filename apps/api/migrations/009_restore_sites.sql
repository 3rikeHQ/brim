-- Site verification is back. 008 dropped these, so anything listed before it must be added again.
create table project_domains (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references projects (id) on delete cascade,
  origin text not null,
  status text not null check (status in ('pending', 'verified', 'failed', 'revoked')),
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  unique (project_id, origin)
);

create table domain_challenges (
  domain_id uuid primary key references project_domains (id) on delete cascade,
  token_hash text not null,
  expires_at timestamptz not null,
  consumed_at timestamptz
);
