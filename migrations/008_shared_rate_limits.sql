-- Deployment prerequisite only: never automatically applied at runtime.
CREATE TABLE rate_limit_buckets (
  key text PRIMARY KEY CHECK (key ~ '^[a-f0-9]{64}$'),
  total_hits integer NOT NULL CHECK (total_hits > 0),
  reset_at timestamptz NOT NULL
);
CREATE INDEX rate_limit_expiry ON rate_limit_buckets(reset_at);
REVOKE ALL ON rate_limit_buckets FROM PUBLIC;

CREATE FUNCTION consume_rate_limit(p_key text, p_window_ms integer)
RETURNS TABLE(total_hits integer, reset_at timestamptz)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,public AS $$
BEGIN
  IF p_key !~ '^[a-f0-9]{64}$' OR p_window_ms <> 900000 THEN
    RAISE EXCEPTION 'Invalid rate limit key/window';
  END IF;
  -- Bound maintenance to indexed, expired rows; no tenant/source data is used.
  IF random() < 0.01 THEN
    DELETE FROM public.rate_limit_buckets WHERE key IN
      (SELECT b.key FROM public.rate_limit_buckets b WHERE b.reset_at < clock_timestamp() - interval '1 hour' LIMIT 1000);
  END IF;
  RETURN QUERY INSERT INTO public.rate_limit_buckets AS b(key,total_hits,reset_at)
    VALUES(p_key,1,clock_timestamp() + interval '15 minutes')
    ON CONFLICT(key) DO UPDATE SET
      total_hits=CASE WHEN b.reset_at <= clock_timestamp() THEN 1 ELSE least(b.total_hits + 1,1000000) END,
      reset_at=CASE WHEN b.reset_at <= clock_timestamp() THEN clock_timestamp() + interval '15 minutes' ELSE b.reset_at END
    RETURNING b.total_hits,b.reset_at;
END $$;
REVOKE ALL ON FUNCTION consume_rate_limit(text,integer) FROM PUBLIC;
-- Existing deployments receive only this new permission, without running the
-- credential-changing role provisioner. Fresh setups grant it in roles.js.
DO $$ BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname='everwell_app') THEN
    GRANT EXECUTE ON FUNCTION consume_rate_limit(text,integer) TO everwell_app;
  END IF;
END $$;
