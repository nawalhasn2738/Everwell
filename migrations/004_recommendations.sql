ALTER TABLE jobs ADD COLUMN analysis_id uuid;
ALTER TABLE jobs ADD CONSTRAINT jobs_analysis_tenant_fk FOREIGN KEY(company_id,analysis_id) REFERENCES analyses(company_id,id);
ALTER TABLE jobs DROP CONSTRAINT jobs_type_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_type_check CHECK(type IN ('foundation_check','survey_analysis','recommendation_analysis'));
ALTER TABLE jobs ADD CONSTRAINT recommendation_job_requires_analysis CHECK(type<>'recommendation_analysis' OR analysis_id IS NOT NULL);
CREATE FUNCTION guard_recommendation_job() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
  IF NEW.type='recommendation_analysis' AND NOT EXISTS (
    SELECT 1 FROM analyses WHERE company_id=NEW.company_id AND id=NEW.analysis_id AND status='completed' AND result IS NOT NULL
  ) THEN RAISE EXCEPTION 'Recommendations require a completed analysis' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER jobs_require_completed_analysis BEFORE INSERT OR UPDATE OF analysis_id,type,company_id ON jobs FOR EACH ROW EXECUTE FUNCTION guard_recommendation_job();
CREATE TABLE recommendation_runs (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id),
  analysis_id uuid NOT NULL,
  job_id uuid NOT NULL UNIQUE,
  run_key text NOT NULL,
  engine_version text NOT NULL,
  playbook jsonb NOT NULL,
  source_hash text NOT NULL,
  questionnaire_version integer,
  source_metadata jsonb NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK(status IN ('queued','running','completed','failed')),
  progress integer NOT NULL DEFAULT 0 CHECK(progress BETWEEN 0 AND 100),
  stage text NOT NULL DEFAULT 'queued',
  result jsonb,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE(company_id,id), UNIQUE(company_id,id,analysis_id), UNIQUE(company_id,run_key),
  FOREIGN KEY(company_id,analysis_id) REFERENCES analyses(company_id,id),
  FOREIGN KEY(company_id,job_id) REFERENCES jobs(company_id,id),
  FOREIGN KEY(company_id,questionnaire_version) REFERENCES questionnaires(company_id,version)
);
CREATE INDEX recommendation_runs_company ON recommendation_runs(company_id,created_at DESC);
CREATE TABLE rule_evaluations (
  company_id uuid NOT NULL, run_id uuid NOT NULL, id text NOT NULL,
  rule_id text NOT NULL CHECK(rule_id IN ('ui_clutter','personalisation','usability_difficulty','trust_service','pricing_complaints','support_response_time')),
  triggered boolean NOT NULL, detail jsonb NOT NULL,
  PRIMARY KEY(company_id,run_id,id),
  FOREIGN KEY(company_id,run_id) REFERENCES recommendation_runs(company_id,id) ON DELETE CASCADE
);
CREATE TABLE gaps (
  company_id uuid NOT NULL, run_id uuid NOT NULL, id text NOT NULL, analysis_id uuid NOT NULL,
  rule_id text NOT NULL, trigger_id text,
  certainty text NOT NULL CHECK(certainty IN ('supported_finding','hypothesis')),
  kind text NOT NULL CHECK(kind IN ('underperforming','conflicting','missing','weak','opportunity','unverified_context','unassessed')),
  detail jsonb NOT NULL,
  PRIMARY KEY(company_id,run_id,id),
  FOREIGN KEY(company_id,run_id,analysis_id) REFERENCES recommendation_runs(company_id,id,analysis_id) ON DELETE CASCADE,
  FOREIGN KEY(company_id,run_id,trigger_id) REFERENCES rule_evaluations(company_id,run_id,id)
);
CREATE TABLE recommendations (
  company_id uuid NOT NULL, run_id uuid NOT NULL, id text NOT NULL, analysis_id uuid NOT NULL,
  status text NOT NULL CHECK(status='hypothesis'),
  priority_score integer NOT NULL,
  detail jsonb NOT NULL,
  PRIMARY KEY(company_id,run_id,id), UNIQUE(company_id,run_id,id,analysis_id),
  FOREIGN KEY(company_id,run_id,analysis_id) REFERENCES recommendation_runs(company_id,id,analysis_id) ON DELETE CASCADE
);
CREATE TABLE recommendation_triggers (
  company_id uuid NOT NULL, run_id uuid NOT NULL, recommendation_id text NOT NULL, trigger_id text NOT NULL,
  PRIMARY KEY(company_id,run_id,recommendation_id,trigger_id),
  FOREIGN KEY(company_id,run_id,recommendation_id) REFERENCES recommendations(company_id,run_id,id) ON DELETE CASCADE,
  FOREIGN KEY(company_id,run_id,trigger_id) REFERENCES rule_evaluations(company_id,run_id,id)
);
CREATE TABLE recommendation_gaps (
  company_id uuid NOT NULL, run_id uuid NOT NULL, recommendation_id text NOT NULL, gap_id text NOT NULL,
  PRIMARY KEY(company_id,run_id,recommendation_id,gap_id),
  FOREIGN KEY(company_id,run_id,recommendation_id) REFERENCES recommendations(company_id,run_id,id) ON DELETE CASCADE,
  FOREIGN KEY(company_id,run_id,gap_id) REFERENCES gaps(company_id,run_id,id)
);
CREATE TABLE recommendation_evidence (
  company_id uuid NOT NULL, run_id uuid NOT NULL, recommendation_id text NOT NULL,
  analysis_id uuid NOT NULL, theme_id text NOT NULL, response_id uuid NOT NULL, quote text NOT NULL CHECK(length(quote)>=8),
  PRIMARY KEY(company_id,run_id,recommendation_id,theme_id,response_id),
  FOREIGN KEY(company_id,run_id,recommendation_id,analysis_id) REFERENCES recommendations(company_id,run_id,id,analysis_id) ON DELETE CASCADE,
  FOREIGN KEY(company_id,analysis_id,theme_id,response_id) REFERENCES theme_responses(company_id,analysis_id,theme_id,response_id)
);
CREATE FUNCTION guard_recommendation_quote() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM responses r WHERE r.company_id=NEW.company_id AND r.id=NEW.response_id
    AND position(NEW.quote IN r.text)>0 AND EXISTS (SELECT 1 FROM jsonb_each_text(r.raw_values) cell WHERE position(NEW.quote IN cell.value)>0))
  THEN RAISE EXCEPTION 'Recommendation quote is not an original source substring' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER verify_recommendation_quote BEFORE INSERT OR UPDATE ON recommendation_evidence FOR EACH ROW EXECUTE FUNCTION guard_recommendation_quote();
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['recommendation_runs','rule_evaluations','gaps','recommendations','recommendation_triggers','recommendation_gaps','recommendation_evidence'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',table_name);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (company_id=nullif(current_setting(''app.company_id'',true),'''')::uuid) WITH CHECK (company_id=nullif(current_setting(''app.company_id'',true),'''')::uuid)',table_name);
  END LOOP;
END $$;
