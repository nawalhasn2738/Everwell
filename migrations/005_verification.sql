-- Preserve the existing schema and add defense in depth for source references.
CREATE FUNCTION verify_analysis_response_source() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM analyses a JOIN responses r ON r.company_id=a.company_id AND r.survey_id=a.survey_id
    WHERE a.company_id=NEW.company_id AND a.id=NEW.analysis_id AND r.id=NEW.response_id)
  THEN RAISE EXCEPTION 'Analysis response does not belong to the source survey' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER verify_analysis_response_source BEFORE INSERT OR UPDATE ON analysis_responses FOR EACH ROW EXECUTE FUNCTION verify_analysis_response_source();
CREATE FUNCTION verify_theme_quote_source() RETURNS trigger LANGUAGE plpgsql SET search_path=public,pg_temp AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM analyses a JOIN responses r ON r.company_id=a.company_id AND r.survey_id=a.survey_id
    WHERE a.company_id=NEW.company_id AND a.id=NEW.analysis_id AND r.id=NEW.response_id
    AND length(trim(NEW.evidence))>=8 AND position(NEW.evidence IN r.text)>0
    AND EXISTS (SELECT 1 FROM jsonb_each_text(r.raw_values) cell WHERE position(NEW.evidence IN cell.value)>0))
  THEN RAISE EXCEPTION 'Theme quote is not an original source substring' USING ERRCODE='23514'; END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER verify_theme_quote_source BEFORE INSERT OR UPDATE ON theme_responses FOR EACH ROW EXECUTE FUNCTION verify_theme_quote_source();
