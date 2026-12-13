-- Add expression HNSW index using halfvec(3072) so 3072-dim Gemini embeddings are indexed cleanly
CREATE INDEX IF NOT EXISTS "Embedding_vector_halfvec_hnsw_idx"
  ON "Embedding"
  USING hnsw ((vector::halfvec(3072)) halfvec_cosine_ops);
