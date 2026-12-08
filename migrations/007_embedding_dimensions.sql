-- Retain existing vectors/cache keys. Discovery uses JS cosine clustering, so
-- this cache needs no fixed-dimension vector index. RLS and grants are unchanged.
ALTER TABLE embedding_cache ALTER COLUMN embedding TYPE vector USING embedding::vector;
ALTER TABLE embedding_cache DROP CONSTRAINT embedding_cache_dimensions_check;
ALTER TABLE embedding_cache ADD CONSTRAINT embedding_cache_dimensions_match
  CHECK (dimensions BETWEEN 1 AND 4096 AND vector_dims(embedding)=dimensions);
ALTER TABLE embedding_cache ADD COLUMN provider text NOT NULL DEFAULT 'openai'
  CHECK (provider IN ('openai','ollama'));
