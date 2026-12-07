CREATE TABLE questionnaires (
  company_id uuid NOT NULL REFERENCES companies(id),
  version integer NOT NULL CHECK (version > 0),
  context jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(company_id,version)
);
CREATE TABLE analyses (
  id uuid PRIMARY KEY,
  company_id uuid NOT NULL REFERENCES companies(id),
  survey_id uuid NOT NULL,
  job_id uuid NOT NULL UNIQUE,
  run_key text NOT NULL,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','completed','failed')),
  progress integer NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  stage text NOT NULL DEFAULT 'queued',
  model text NOT NULL,
  embedding_model text NOT NULL,
  prompt_version text NOT NULL,
  params jsonb NOT NULL,
  questionnaire_version integer,
  questionnaire jsonb NOT NULL,
  result jsonb,
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  UNIQUE(company_id,id),
  UNIQUE(company_id,run_key),
  FOREIGN KEY(company_id,survey_id) REFERENCES surveys(company_id,id),
  FOREIGN KEY(company_id,job_id) REFERENCES jobs(company_id,id),
  FOREIGN KEY(company_id,questionnaire_version) REFERENCES questionnaires(company_id,version)
);
CREATE INDEX analyses_company ON analyses(company_id,created_at DESC);
CREATE TABLE embedding_cache (
  company_id uuid NOT NULL REFERENCES companies(id),
  cache_key text NOT NULL,
  model text NOT NULL,
  dimensions integer NOT NULL,
  embedding vector(1536) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(company_id,cache_key),
  CHECK (dimensions=1536)
);
CREATE TABLE llm_cache (
  company_id uuid NOT NULL REFERENCES companies(id),
  cache_key text NOT NULL,
  value jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(company_id,cache_key)
);
CREATE TABLE themes (
  company_id uuid NOT NULL REFERENCES companies(id),
  analysis_id uuid NOT NULL,
  id text NOT NULL,
  label text NOT NULL,
  description text NOT NULL,
  count integer NOT NULL CHECK (count>0),
  share double precision NOT NULL CHECK (share BETWEEN 0 AND 1),
  sentiment jsonb NOT NULL,
  quotes jsonb NOT NULL,
  PRIMARY KEY(company_id,analysis_id,id),
  FOREIGN KEY(company_id,analysis_id) REFERENCES analyses(company_id,id) ON DELETE CASCADE
);
CREATE TABLE analysis_responses (
  company_id uuid NOT NULL REFERENCES companies(id),
  analysis_id uuid NOT NULL,
  response_id uuid NOT NULL,
  sentiment text NOT NULL CHECK(sentiment IN ('positive','negative','neutral')),
  mixed boolean NOT NULL,
  relevant boolean NOT NULL,
  PRIMARY KEY(company_id,analysis_id,response_id),
  FOREIGN KEY(company_id,analysis_id) REFERENCES analyses(company_id,id) ON DELETE CASCADE,
  FOREIGN KEY(company_id,response_id) REFERENCES responses(company_id,id)
);
CREATE TABLE theme_responses (
  company_id uuid NOT NULL REFERENCES companies(id),
  analysis_id uuid NOT NULL,
  theme_id text NOT NULL,
  response_id uuid NOT NULL,
  sentiment text NOT NULL CHECK(sentiment IN ('positive','negative','neutral')),
  mixed boolean NOT NULL,
  evidence text NOT NULL CHECK(length(evidence)>0),
  PRIMARY KEY(company_id,analysis_id,theme_id,response_id),
  FOREIGN KEY(company_id,analysis_id,theme_id) REFERENCES themes(company_id,analysis_id,id) ON DELETE CASCADE,
  FOREIGN KEY(company_id,analysis_id,response_id) REFERENCES analysis_responses(company_id,analysis_id,response_id) ON DELETE CASCADE
);
CREATE TABLE segment_stats (
  company_id uuid NOT NULL REFERENCES companies(id),
  analysis_id uuid NOT NULL,
  theme_id text NOT NULL,
  generation text NOT NULL,
  count integer NOT NULL,
  share double precision NOT NULL,
  sample_size integer NOT NULL,
  low_sample boolean NOT NULL,
  sentiment jsonb NOT NULL,
  PRIMARY KEY(company_id,analysis_id,theme_id,generation),
  FOREIGN KEY(company_id,analysis_id,theme_id) REFERENCES themes(company_id,analysis_id,id) ON DELETE CASCADE
);
DO $$
DECLARE table_name text;
BEGIN
  FOREACH table_name IN ARRAY ARRAY['questionnaires','analyses','embedding_cache','llm_cache','themes','analysis_responses','theme_responses','segment_stats'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY',table_name);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY',table_name);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (company_id=nullif(current_setting(''app.company_id'',true),'''')::uuid) WITH CHECK (company_id=nullif(current_setting(''app.company_id'',true),'''')::uuid)',table_name);
  END LOOP;
END $$;
ALTER TABLE jobs DROP CONSTRAINT jobs_type_check;
ALTER TABLE jobs ADD CONSTRAINT jobs_type_check CHECK(type IN ('foundation_check','survey_analysis'));
ALTER TABLE jobs ADD CONSTRAINT analysis_job_requires_survey CHECK(type<>'survey_analysis' OR survey_id IS NOT NULL);
