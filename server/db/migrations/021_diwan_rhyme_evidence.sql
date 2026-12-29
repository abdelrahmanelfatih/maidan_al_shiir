CREATE TABLE IF NOT EXISTS rawi_taxonomy (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  arabic_name TEXT NOT NULL,
  transliterated_name TEXT NOT NULL,
  description TEXT NOT NULL,
  display_order INTEGER NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS poem_rhyme_evidence (
  id BIGSERIAL PRIMARY KEY,
  poem_id UUID NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  rawi_id INTEGER REFERENCES rawi_taxonomy(id) ON DELETE RESTRICT,
  qafiya_text TEXT,
  final_written_character TEXT,
  classification_kind TEXT NOT NULL CHECK (classification_kind IN ('explicit_source','validated_computational')),
  evidence_scope TEXT NOT NULL CHECK (evidence_scope IN ('poem','verse','collection_selection')),
  source_id INTEGER REFERENCES sources(id) ON DELETE RESTRICT,
  source_label TEXT NOT NULL DEFAULT '',
  source_locator TEXT NOT NULL DEFAULT '',
  provenance TEXT NOT NULL,
  methodology_version TEXT,
  uncertainty TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK (status IN ('verified','probable','ambiguous','conflicting','unknown')),
  UNIQUE (poem_id, rawi_id, qafiya_text, source_id, source_locator, classification_kind)
);

CREATE INDEX IF NOT EXISTS poem_rhyme_evidence_rawi_poem_idx
  ON poem_rhyme_evidence (rawi_id, poem_id)
  INCLUDE (classification_kind, evidence_scope, status, final_written_character);

INSERT INTO rawi_taxonomy (slug, arabic_name, transliterated_name, description, display_order)
VALUES
  ('hamza','ء','hamza','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',1),('alif','ا','alif','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',2),('ba','ب','ba','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',3),('ta','ت','ta','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',4),('tha','ث','tha','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',5),('jim','ج','jim','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',6),('ha','ح','ha','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',7),('kha','خ','kha','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',8),('dal','د','dal','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',9),('dhal','ذ','dhal','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',10),('ra','ر','ra','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',11),('zay','ز','zay','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',12),('sin','س','sin','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',13),('shin','ش','shin','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',14),('sad','ص','sad','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',15),('dad','ض','dad','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',16),('ta-emphatic','ط','ṭa','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',17),('za-emphatic','ظ','ẓa','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',18),('ayn','ع','ayn','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',19),('ghayn','غ','ghayn','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',20),('fa','ف','fa','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',21),('qaf','ق','qaf','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',22),('kaf','ك','kaf','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',23),('lam','ل','lam','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',24),('mim','م','mim','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',25),('nun','ن','nun','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',26),('ha-final','ه','ha','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',27),('waw','و','waw','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',28),('ya','ي','ya','حرف فهرسة محتمل؛ لا يثبت وحده حرف الروي.',29)
ON CONFLICT (slug) DO NOTHING;
