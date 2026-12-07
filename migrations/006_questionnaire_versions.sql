-- Editing context appends a new version; existing analysis references stay valid.
CREATE FUNCTION preserve_questionnaire_version() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'Questionnaire versions are immutable; append a new version' USING ERRCODE='23514';
END $$;
CREATE TRIGGER questionnaire_versions_are_immutable BEFORE UPDATE OR DELETE ON questionnaires FOR EACH ROW EXECUTE FUNCTION preserve_questionnaire_version();
