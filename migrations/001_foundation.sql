CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE companies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9-]+$'),
  name text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  email text NOT NULL CHECK (email = lower(email)),
  password_hash text NOT NULL,
  role text NOT NULL CHECK (role IN ('admin', 'analyst', 'viewer')),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, email),
  UNIQUE(company_id, id)
);
CREATE TABLE documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  created_by uuid NOT NULL,
  title text NOT NULL CHECK (length(title) BETWEEN 1 AND 200),
  content text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'queued', 'processing', 'ready', 'failed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, id),
  FOREIGN KEY(company_id, created_by) REFERENCES users(company_id, id)
);
CREATE TABLE document_chunks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  document_id uuid NOT NULL,
  ordinal integer NOT NULL CHECK (ordinal >= 0),
  content text NOT NULL,
  embedding vector,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, document_id, ordinal),
  FOREIGN KEY(company_id, document_id) REFERENCES documents(company_id, id) ON DELETE CASCADE
);
CREATE TABLE jobs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  requested_by uuid NOT NULL,
  type text NOT NULL CHECK (type IN ('foundation_check')),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  payload jsonb NOT NULL DEFAULT '{}',
  attempts integer NOT NULL DEFAULT 0,
  available_at timestamptz NOT NULL DEFAULT now(),
  locked_at timestamptz,
  lock_token uuid,
  finished_at timestamptz,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(company_id, id),
  FOREIGN KEY(company_id, requested_by) REFERENCES users(company_id, id)
);
CREATE INDEX jobs_pending ON jobs(available_at, created_at) WHERE status = 'pending';
CREATE INDEX jobs_company ON jobs(company_id, created_at DESC);
CREATE INDEX documents_company ON documents(company_id, created_at DESC);
CREATE TABLE audit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  actor_id uuid,
  action text NOT NULL,
  entity_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(company_id, actor_id) REFERENCES users(company_id, id)
);
CREATE TABLE sessions (
  sid varchar PRIMARY KEY,
  sess json NOT NULL,
  expire timestamp NOT NULL
);
CREATE INDEX sessions_expire ON sessions(expire);

-- Defense in depth; explicit company predicates also protect connections using
-- a migration/superuser role (which PostgreSQL allows to bypass RLS).
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['users', 'documents', 'document_chunks', 'jobs', 'audit_events'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', table_name);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (company_id = nullif(current_setting(''app.company_id'', true), '''')::uuid) WITH CHECK (company_id = nullif(current_setting(''app.company_id'', true), '''')::uuid)', table_name);
  END LOOP;
END $$;

-- Claim work across tenants without exposing tenant data to the web application.
CREATE FUNCTION claim_job() RETURNS SETOF jobs LANGUAGE sql SECURITY DEFINER SET search_path = public, pg_temp AS $$
  UPDATE jobs SET status = 'running', attempts = attempts + 1,
    locked_at = now(), lock_token = gen_random_uuid()
  WHERE id = (
    SELECT id FROM jobs
    WHERE (status = 'pending' AND available_at <= now())
       OR (status = 'running' AND locked_at < now() - interval '5 minutes')
    ORDER BY created_at FOR UPDATE SKIP LOCKED LIMIT 1
  ) RETURNING *;
$$;
REVOKE ALL ON FUNCTION claim_job() FROM PUBLIC;
