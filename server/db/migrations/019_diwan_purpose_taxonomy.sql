CREATE TABLE IF NOT EXISTS purpose_taxonomy (
  id SERIAL PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  arabic_name TEXT NOT NULL,
  transliterated_name TEXT NOT NULL,
  description TEXT NOT NULL,
  reference_url TEXT NOT NULL,
  display_order INTEGER NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS poem_purpose_evidence (
  id BIGSERIAL PRIMARY KEY,
  poem_id UUID NOT NULL REFERENCES poems(id) ON DELETE CASCADE,
  purpose_id INTEGER NOT NULL REFERENCES purpose_taxonomy(id) ON DELETE RESTRICT,
  source_id INTEGER NOT NULL REFERENCES sources(id) ON DELETE RESTRICT,
  source_label TEXT NOT NULL,
  source_locator TEXT NOT NULL,
  evidence_kind TEXT NOT NULL CHECK (evidence_kind IN ('explicit_poem_heading','collection_chapter','documented_genre')),
  evidence_scope TEXT NOT NULL CHECK (evidence_scope IN ('poem','collection_selection','genre')),
  notes TEXT NOT NULL DEFAULT '',
  UNIQUE (poem_id, purpose_id, source_id, source_locator)
);

CREATE INDEX IF NOT EXISTS poem_purpose_evidence_purpose_source_poem_idx
  ON poem_purpose_evidence (purpose_id, source_id, poem_id)
  INCLUDE (source_label, evidence_kind, evidence_scope);

INSERT INTO purpose_taxonomy (slug, arabic_name, transliterated_name, description, reference_url, display_order)
VALUES
  ('madh', 'المدح', 'praise', 'مدح الأشخاص أو الجماعات أو القيم', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 1),
  ('hija', 'الهجاء', 'satire', 'ذمّ شخص أو جماعة أو سلوك', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 2),
  ('ritha', 'الرثاء', 'elegy', 'تأبين الميت واستحضار مناقبه والحزن عليه', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 3),
  ('ghazal', 'الغزل', 'love poetry', 'التعبير عن الحب والوجد ووصف المحبوب', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 4),
  ('fakhr', 'الفخر', 'boasting', 'الاعتزاز بالنفس أو النسب أو الجماعة', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 5),
  ('hamasa', 'الحماسة', 'heroic poetry', 'الشجاعة والإقدام والقتال ومكارم البطولة', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 6),
  ('hikma', 'الحكمة', 'wisdom', 'التأمل والنصح والأمثال والخبرة الإنسانية', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 7),
  ('wasf', 'الوصف', 'description', 'تصوير الأشخاص أو الأشياء أو الطبيعة أو الوقائع', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 8),
  ('zuhd', 'الزهد', 'ascetic poetry', 'التذكير بفناء الدنيا والتقلل منها', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 9),
  ('itab', 'العتاب', 'reproach', 'لوم المحبوب أو الصديق مع بقاء الصلة', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 10),
  ('hanin', 'الحنين', 'nostalgia', 'الشوق إلى الوطن أو الأهل أو الماضي', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 11),
  ('khamriyyat', 'الخمريات', 'wine poetry', 'وصف الخمر ومجالسها وآثارها في الشعر', 'https://drive.uqu.edu.sa/_/asmohamed/files/Adab%20Gahlee.pdf#page=17', 12)
ON CONFLICT (slug) DO UPDATE SET arabic_name=EXCLUDED.arabic_name, description=EXCLUDED.description,
  reference_url=EXCLUDED.reference_url, display_order=EXCLUDED.display_order;
