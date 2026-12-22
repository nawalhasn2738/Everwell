CREATE TABLE upload_intents (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id),
  created_by uuid NOT NULL,
  filename text NOT NULL CHECK(length(filename) BETWEEN 1 AND 200),
  file_key text NOT NULL UNIQUE CHECK(file_key ~ '^[0-9a-f-]{36}\.csv$'),
  file_bytes integer NOT NULL CHECK(file_bytes BETWEEN 1 AND 52428800),
  file_sha256 text NOT NULL CHECK(file_sha256 ~ '^[a-f0-9]{64}$'),
  settings jsonb NOT NULL,
  state text NOT NULL DEFAULT 'pending' CHECK(state IN ('pending','completed','expired')),
  expires_at timestamptz NOT NULL DEFAULT (now()+interval '5 minutes'),
  survey_id uuid,
  cleanup_token uuid,
  cleanup_until timestamptz,
  cleanup_after timestamptz NOT NULL DEFAULT (now()+interval '6 minutes'),
  cleaned_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY(company_id,created_by) REFERENCES users(company_id,id),
  FOREIGN KEY(company_id,survey_id) REFERENCES surveys(company_id,id),
  CHECK((state='completed')=(survey_id IS NOT NULL))
);
CREATE INDEX upload_intents_expiry ON upload_intents(cleanup_after);
ALTER TABLE upload_intents ENABLE ROW LEVEL SECURITY;
ALTER TABLE upload_intents FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON upload_intents
 USING(company_id=nullif(current_setting('app.company_id',true),'')::uuid)
 WITH CHECK(company_id=nullif(current_setting('app.company_id',true),'')::uuid);
REVOKE ALL ON upload_intents FROM PUBLIC;
-- The migration owner must be able to perform bounded global housekeeping even
-- on managed PostgreSQL where it is not a superuser or BYPASSRLS role. Runtime
-- roles are never members of this owner. FORCE RLS still applies to them.
DO $$ BEGIN
 EXECUTE format('CREATE POLICY upload_cleanup_owner ON upload_intents TO %I USING(true) WITH CHECK(true)',current_user);
END $$;

CREATE FUNCTION claim_upload_cleanup(p_limit integer)
RETURNS TABLE(id uuid,company_id uuid,file_key text,cleanup_token uuid,state text)
LANGUAGE sql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
 WITH chosen AS (
  SELECT u.id FROM public.upload_intents u
  WHERE u.cleanup_after<now() AND u.expires_at<now()-interval '1 minute'
    AND (u.cleanup_until IS NULL OR u.cleanup_until<now())
  ORDER BY u.cleanup_after FOR UPDATE SKIP LOCKED LIMIT least(greatest(p_limit,1),10)
 ) UPDATE public.upload_intents u SET
   state=CASE WHEN u.state='pending' THEN 'expired' ELSE u.state END,
   cleanup_token=gen_random_uuid(),cleanup_until=now()+interval '1 minute'
 FROM chosen WHERE u.id=chosen.id RETURNING u.id,u.company_id,u.file_key,u.cleanup_token,u.state
$$;
CREATE FUNCTION finish_upload_cleanup(p_id uuid,p_token uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
 UPDATE public.upload_intents SET cleaned_at=now(),cleanup_after=now()+interval '1 day',cleanup_token=NULL,cleanup_until=NULL
 WHERE id=p_id AND cleanup_token=p_token AND cleanup_until>now();
 RETURN FOUND;
END $$;
REVOKE ALL ON FUNCTION claim_upload_cleanup(integer),finish_upload_cleanup(uuid,uuid) FROM PUBLIC;
DO $$ BEGIN
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='everwell_app') THEN
  GRANT SELECT,INSERT,UPDATE ON upload_intents TO everwell_app;
 END IF;
 IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname='everwell_worker') THEN
  GRANT EXECUTE ON FUNCTION claim_upload_cleanup(integer),finish_upload_cleanup(uuid,uuid) TO everwell_worker;
 END IF;
END $$;
