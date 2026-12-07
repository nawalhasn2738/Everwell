CREATE TABLE surveys (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id),
  created_by uuid NOT NULL,
  filename text NOT NULL,
  file_key text NOT NULL UNIQUE CHECK (file_key ~ '^[0-9a-f-]{36}\.csv$'),
  file_bytes integer NOT NULL CHECK (file_bytes > 0),
  file_sha256 text NOT NULL,
  headers jsonb NOT NULL,
  settings jsonb NOT NULL,
  mapping jsonb NOT NULL DEFAULT '{}',
  validation jsonb NOT NULL DEFAULT '{}',
  statistics jsonb,
  status text NOT NULL DEFAULT 'uploaded' CHECK (status IN ('uploaded','invalid','ready')),
  mapping_version integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  validated_at timestamptz,
  UNIQUE(company_id, id),
  FOREIGN KEY(company_id, created_by) REFERENCES users(company_id, id),
  CHECK (status <> 'ready' OR (validation->>'valid' = 'true' AND (statistics->>'respondents')::integer > 0) IS TRUE)
);
CREATE INDEX surveys_company ON surveys(company_id, created_at DESC);
CREATE TABLE responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  company_id uuid NOT NULL REFERENCES companies(id),
  survey_id uuid NOT NULL,
  respondent_id text NOT NULL CHECK (length(respondent_id) BETWEEN 1 AND 200),
  source_row integer NOT NULL CHECK (source_row >= 2),
  age integer CHECK (age BETWEEN 0 AND 120),
  birth_year integer,
  generation text NOT NULL,
  region text NOT NULL,
  rating double precision,
  likes text NOT NULL,
  dislikes text NOT NULL,
  text text NOT NULL CHECK (length(text) > 0),
  raw_values jsonb NOT NULL,
  untrusted_instructions boolean NOT NULL DEFAULT false,
  embedding vector,
  UNIQUE(company_id, survey_id, respondent_id),
  UNIQUE(company_id, id),
  FOREIGN KEY(company_id, survey_id) REFERENCES surveys(company_id, id) ON DELETE CASCADE
);
CREATE INDEX responses_segments ON responses(company_id,survey_id,generation);
ALTER TABLE surveys ENABLE ROW LEVEL SECURITY;
ALTER TABLE surveys FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON surveys
  USING (company_id = nullif(current_setting('app.company_id', true), '')::uuid)
  WITH CHECK (company_id = nullif(current_setting('app.company_id', true), '')::uuid);
ALTER TABLE responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE responses FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON responses
  USING (company_id = nullif(current_setting('app.company_id', true), '')::uuid)
  WITH CHECK (company_id = nullif(current_setting('app.company_id', true), '')::uuid);

-- Foundation for the next phase's execution boundary; no analysis job type is
-- introduced here. Every future survey-linked job must pass this database gate.
ALTER TABLE jobs ADD COLUMN survey_id uuid;
ALTER TABLE jobs ADD CONSTRAINT jobs_survey_tenant_fk FOREIGN KEY(company_id,survey_id) REFERENCES surveys(company_id,id);
CREATE FUNCTION guard_survey_job() RETURNS trigger LANGUAGE plpgsql SET search_path = public, pg_temp AS $$
DECLARE survey surveys; actual_count integer;
BEGIN
  IF NEW.survey_id IS NOT NULL THEN
    SELECT * INTO survey FROM surveys WHERE company_id=NEW.company_id AND id=NEW.survey_id FOR SHARE;
    SELECT count(*) INTO actual_count FROM responses WHERE company_id=NEW.company_id AND survey_id=NEW.survey_id;
    IF survey.id IS NULL OR survey.status <> 'ready' OR (survey.validation->>'valid') IS DISTINCT FROM 'true'
      OR actual_count = 0 OR actual_count IS DISTINCT FROM (survey.statistics->>'respondents')::integer THEN
      RAISE EXCEPTION 'Survey is not validated and ready for analysis' USING ERRCODE='23514';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER jobs_require_valid_survey BEFORE INSERT OR UPDATE OF survey_id, company_id ON jobs FOR EACH ROW EXECUTE FUNCTION guard_survey_job();
