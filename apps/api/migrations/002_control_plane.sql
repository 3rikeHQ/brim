create table organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(name) between 1 and 100),
  status text not null default 'active' check (status in ('active', 'suspended')),
  created_at timestamptz not null default now()
);

create table memberships (
  organization_id uuid not null references organizations (id) on delete cascade,
  user_id text not null references "user" (id) on delete cascade,
  role text not null check (role in ('owner', 'admin', 'developer', 'viewer')),
  created_at timestamptz not null default now(),
  primary key (organization_id, user_id)
);
create index memberships_user_idx on memberships (user_id);

create table projects (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references organizations (id) on delete cascade,
  public_id text not null unique,
  name text not null check (length(name) between 1 and 100),
  environment text not null check (environment in ('development', 'staging', 'production')),
  status text not null default 'active' check (status in ('active', 'disabled', 'suspended', 'archived')),
  networks text[] not null check (cardinality(networks) > 0 and networks <@ array['testnet', 'mainnet']),
  config_version integer not null default 1,
  created_at timestamptz not null default now()
);
create index projects_organization_idx on projects (organization_id);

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

create table transport_bindings (
  project_id uuid not null references projects (id) on delete cascade,
  provider text not null check (provider in ('walletconnect')),
  state text not null default 'not_requested' check (state in
    ('not_requested', 'pending_approval', 'provisioning', 'active', 'degraded', 'suspended', 'revoked', 'not_supported')),
  updated_at timestamptz not null default now(),
  primary key (project_id, provider)
);

create table audit_events (
  id bigserial primary key,
  organization_id uuid not null references organizations (id) on delete cascade,
  project_id uuid references projects (id) on delete cascade,
  actor_user_id text,
  action text not null,
  created_at timestamptz not null default now()
);
create index audit_events_org_idx on audit_events (organization_id, created_at desc);
