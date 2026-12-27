-- Attach the verified variants to a canonical identity without redirecting or
-- rewriting historical poem attributions. The anchors also make this a no-op
-- on clean installations that have not loaded the reviewed corpus.
WITH reviewed(variant_anchor, canonical_anchor, qid, evidence) AS (
  VALUES
    ('openiti-0460abuishaqilbiri-diwan-jk007563-ara1-line-00220', 'bayanat-arwikisource-66983', 'Q11903899',
      '{"basis":"OpenITI 0460AbuIshaqIlbiri.Diwan and Bayanat name, Andalusian attribution and biographic identifier","profilePeriod":"andalusian"}'::jsonb),
    ('bayanat-arwikisource-100007', 'bayanat-arwikisource-100001', 'Q12186911',
      '{"basis":"Both Bayanat source records have the same author identifier and 938 death year; names differ in vocalization","profilePeriod":"abbasid","deathYear":938}'::jsonb),
    ('openiti-0385wawadimashqi-diwan-jk007611-ara1-line-00064', 'bayanat-arwikisource-89242', 'Q6738660',
      '{"basis":"OpenITI 0385WawaDimashqi.Diwan and Bayanat document the same rare sobriquet, Damascene nisba and Abbasid attribution","profilePeriod":"abbasid"}'::jsonb),
    ('zuhayr-muallaqa', 'bayanat-arwikisource-64579', 'Q228566',
      '{"basis":"Named Muallaqa attribution, same transliteration and independent biography; only the legacy profile lacked a period","profilePeriod":"pre_islamic","authority":"https://islamansiklopedisi.org.tr/zuheyr-b-ebu-sulma"}'::jsonb),
    ('bayanat-arwikisource-104521', 'hallberg-hindawi-51703160-block-0003', 'Q4164543',
      '{"basis":"Bayanat authority and Hallberg credited Hindawi diwan agree on the same author and death year; modern and Nahda are retained as separate source classifications","deathYear":1945,"sourceEdition":"https://www.hindawi.org/books/51703160/","authority":"https://islamansiklopedisi.org.tr/maruf-er-rusafi"}'::jsonb)
)
INSERT INTO poet_identity_links (variant_poet_id, canonical_poet_id, evidence)
SELECT v.poet_id, c.poet_id, r.evidence || jsonb_build_object(
  'variantAnchor', r.variant_anchor, 'canonicalAnchor', r.canonical_anchor, 'authorQid', r.qid)
FROM reviewed r
JOIN poems v ON v.corpus_slug = r.variant_anchor
JOIN poems c ON c.corpus_slug = r.canonical_anchor
JOIN poets vp ON vp.id = v.poet_id
JOIN poets cp ON cp.id = c.poet_id
JOIN sources vs ON vs.id = v.source_id
JOIN sources cs ON cs.id = c.source_id
WHERE v.poet_id <> c.poet_id AND vp.normalized_name = cp.normalized_name
  AND (CASE WHEN vs.slug = 'bayanat-arwikisource-core-20261001' THEN v.notes::jsonb->>'qid' = r.qid ELSE true END)
  AND (CASE WHEN cs.slug = 'bayanat-arwikisource-core-20261001' THEN c.notes::jsonb->>'qid' = r.qid ELSE true END)
  AND (vs.slug = 'bayanat-arwikisource-core-20261001' OR cs.slug = 'bayanat-arwikisource-core-20261001')
ON CONFLICT (variant_poet_id) DO NOTHING;
