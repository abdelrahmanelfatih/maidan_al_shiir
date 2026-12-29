const { createHash } = require('node:crypto');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { withTransaction, closePool } = require('./pool');
const { assertAdminTarget } = require('./config');
const { PUBLIC_POEM_ELIGIBILITY_SQL } = require('../lib/publicationEligibility');
const { normalizeText } = require('../lib/textSearch');
const { loadWitness, witnessDigest, archiveReviewedPoem } = require('./archive-literary-witness');

const corpus = path.join(__dirname, '../data/corpus');
const collectionSlug = 'muallaqat-al-zawzani';
const facsimile = 'https://mc.dlib.nyu.edu/files/books/aub_aco000179/aub_aco000179_lo.pdf';
const authorization = 'Project owner: literary preservation policy and seven Muʿallaqat decision';
const direct = [
  ['imru-al-qais', 1, 2, 78, 'Bayts 16–17 and 23–30 are preserved in the narrative of the historical qaṣīda; the horse description is not a sexual passage.'],
  ['tarafa', 2, 30, 120, 'The gathering, lover and drinking motifs in bayts 53–67 are part of the poem’s meditation on mortality; bayt 84 refers to relief from distress.'],
  ['amr-ibn-kulthum', 5, 83, 103, 'The cupbearer, sensual prelude and tribal boasting are preserved in their classical literary setting, not presented as recommendations.'],
  ['antara', 6, 94, 75, 'The lexical sexual hit is a percussion simile; drinking, generosity and martial self-description are part of the historical poem.']
];
const recovered = [
  { name: 'labid', revision: 613112, count: 88, position: 4, page: 62,
    digest: 'a082c8a7759e5c2bae311682a3700f17844c19a70e1bba71b82f2eac4e86cdad',
    rationale: 'The pinned revision contains two complete presentations. Retain its first, vocalized 88-bayt block, including its reading قرامها; do not merge the blocks. The revelry passage is preserved in literary context.' },
  { name: 'zuhayr', revision: 532026, count: 62, position: 3, page: 49,
    digest: '1295e69c43e990cd974d8b5deed4e153df87b07b251cf0efbc394ef21b2ab818',
    rationale: 'The pinned 62-bayt Wikisource template begins on its first parameter line. The 61-bayt legacy excerpt matches the ordered suffix. Preserve both witnesses and link the complete digital witness.' }
];

function sourceBlocks(specification) {
  const { name, revision, digest } = specification;
  const source = JSON.parse(readFileSync(path.join(corpus, 'witnesses', `${name}-arwikisource-${revision}.json`), 'utf8'));
  const content = source.slots.main.content;
  if (source.revid !== revision || createHash('sha256').update(content).digest('hex') !== digest) {
    throw new Error('Pinned Wikisource revision changed: ' + revision);
  }
  return [...content.matchAll(/\{\{أبيات(?:\||[\r\n])([\s\S]*?)\}\}/g)].map(match => {
    const lines = match[1].split(/\r?\n/).filter(line => line.includes('\\\\'));
    return lines.map((line, index) => {
      const halves = line.replace(/^\|/, '').split('\\\\')
        .map(half => half.trim().replace(/^'''|'''$/g, '').replace(/ـ/g, '').trim());
      if (halves.length !== 2 || halves.some(half => !half || /[{}<>|']/.test(half))) {
        throw new Error('Ambiguous source hemistich at bayt ' + (index + 1));
      }
      const [sadr, ajuz] = halves;
      return { verseOrder: index + 1, unitType: 'bayt', sadr, ajuz, text: sadr + '\n' + ajuz };
    });
  });
}

const slugFor = name => name + '-muallaqa';
const normalizedBayt = ({ sadr, ajuz }) => normalizeText((sadr + ' ' + ajuz).replace(/'''/g, ''));
const concordance = (left, right) => left.length === right.length &&
  left.every((verse, index) => normalizedBayt(verse) === normalizedBayt(right[index]));

function checkLegacy(witness, original) {
  if (!original || witness.poem.source_slug !== 'arabic-wikisource' ||
      witness.poem.source_edition !== original.sourceEdition || witness.poem.sourceUrl !== original.sourceUrl ||
      witness.poem.reuse_permission !== original.reusePermission ||
      witness.verses.length !== original.verses.length ||
      witness.verses.some((verse, index) => {
        const saved = original.verses[index];
        return verse.verseOrder !== saved.verseOrder || verse.sadr !== saved.sadr || verse.ajuz !== saved.ajuz;
      })) {
    throw new Error('Legacy witness no longer matches the retained source snapshot: ' + witness.poem.corpus_slug);
  }
}

function reviewedSourceVerses(original, specification) {
  const { name, count } = specification;
  const blocks = sourceBlocks(specification);
  const verses = blocks[0];
  if (verses?.length !== count || (name === 'labid'
    ? !(blocks.length === 2 && concordance(original.verses.slice(0, count), verses) &&
        concordance(original.verses.slice(count), blocks[1]) &&
        normalizedBayt(verses[12]).endsWith('وقرامها') && normalizedBayt(blocks[1][12]).endsWith('وفرامها'))
    : !(blocks.length === 1 && concordance(original.verses, verses.slice(1))))) {
    throw new Error('Pinned text does not establish the reviewed boundaries: ' + name);
  }
  return verses;
}

async function recoverWitness(client, original, specification, verses) {
  const { name, revision } = specification;
  const slug = slugFor(name) + '-arwikisource-' + revision;
  const url = 'https://ar.wikisource.org/wiki/Special:PermanentLink/' + revision;
  const { rows: [inserted] } = await client.query(`
    INSERT INTO poems (corpus_slug, title, normalized_title, poet_id, literary_period_id,
      poem_form, language_variant, provenance_status, visibility, publication_status,
      copyright_status, source_id, source_url, notes, needs_verification, completeness_status,
      source_edition, reuse_permission, acceptance_status, authenticity_status, text_integrity_status, boundary_status)
    SELECT $1, title, normalized_title, poet_id, literary_period_id, poem_form, language_variant,
      provenance_status, 'private', 'pending_review', copyright_status, source_id, $2, $3, true, 'complete',
      $4, reuse_permission, 'pending_review', 'accepted', 'accepted', 'accepted' FROM poems WHERE id=$5
    ON CONFLICT (corpus_slug) DO NOTHING RETURNING id`,
  [slug, url, 'Arabic Wikisource contributors, revision ' + revision + '. ' + specification.rationale,
    'Arabic Wikisource revision ' + revision, original.poem.id]);
  if (inserted) {
    await client.query(`
      INSERT INTO verses (poem_id, verse_order, sadr, ajuz, text, normalized_text)
      SELECT $1, n, sadr, ajuz, text, normalized FROM unnest($2::int[], $3::text[], $4::text[], $5::text[], $6::text[])
        AS r(n, sadr, ajuz, text, normalized)`,
    [inserted.id, verses.map(v => v.verseOrder), verses.map(v => v.sadr), verses.map(v => v.ajuz),
      verses.map(v => v.text), verses.map(normalizedBayt)]);
  }
  const witness = await loadWitness(client, slug);
  if (witness.poem.sourceUrl !== url || witness.poem.sourceId !== original.poem.sourceId ||
      witness.poem.source_edition !== 'Arabic Wikisource revision ' + revision ||
      witnessDigest(witness.verses) !== witnessDigest(verses)) {
    throw new Error('Stored recovered witness differs from reviewed revision: ' + slug);
  }
  return witness;
}

async function linkWitness(client, collectionId, witness, position, page, rationale, replacedId) {
  const { rows: [prior] } = await client.query(`
    SELECT poem_id, source_id FROM literary_collection_members WHERE collection_id=$1 AND position=$2 FOR UPDATE`,
  [collectionId, position]);
  if (prior?.poem_id === witness.poem.id && prior.source_id === witness.poem.sourceId) return;
  if (prior && prior.poem_id !== replacedId) throw new Error('Unexpected existing witness at position ' + position);
  const values = [collectionId, position, witness.poem.id, witness.poem.sourceId, facsimile + '#page=' + (page + 8),
    'شرح الزوزني، ص ' + page, witness.poem.sourceUrl, rationale];
  if (prior) {
    await client.query(`
      UPDATE literary_collection_members SET poem_id=$3, source_id=$4, witness_form='complete',
        reference_url=$5, source_locator=$6, comparison_url=$7, evidence=$8,
        notes='الشاهد الكامل من ويكي مصدر؛ بقي المقتطف الأقدم في الديوان.', verified_at=now()
      WHERE collection_id=$1 AND position=$2`, values);
  } else {
    await client.query(`
      INSERT INTO literary_collection_members (collection_id, position, poem_id, source_id,
        member_form, witness_form, verification_status, reference_url, source_locator, comparison_url, evidence, notes, verified_at)
      VALUES ($1,$2,$3,$4,'complete','complete','verified',$5,$6,$7,$8,
        'شاهد من ويكي مصدر، لا تفريغ للطبعة المصوّرة.',now())`, values);
  }
}

async function publishReviewedMuallaqat({ apply = false } = {}) {
  const originals = new Map(JSON.parse(readFileSync(path.join(corpus, 'wikisource-classical.json'), 'utf8'))
    .poems.map(poem => [poem.corpusSlug, poem]));
  return withTransaction(async client => {
    await assertAdminTarget(client);
    const { rows: [collection] } = await client.query(
      'SELECT id FROM literary_collections WHERE slug=$1 AND documented_count=7 FOR UPDATE', [collectionSlug]);
    if (!collection) throw new Error('Run the existing al-Zawzanī collection seed first.');
    const report = [];
    for (const [name, position, page, count, rationale] of direct) {
      const slug = slugFor(name);
      const witness = await loadWitness(client, slug);
      checkLegacy(witness, originals.get(slug));
      const codes = witness.poem.acceptance_reason_codes;
      if (!codes.length || codes.some(code => !['sensitive_explicit_sexual', 'sensitive_wine', 'archival_context_reviewed'].includes(code))) {
        throw new Error('Legacy witness has a hold outside the authorized contextual review: ' + slug);
      }
      if (witness.verses.length !== count || new Set(witness.verses.map(normalizedBayt)).size !== count) {
        throw new Error('Unexpected legacy verse count or duplication: ' + slug);
      }
      if (apply) {
        await archiveReviewedPoem(client, witness, { digest: witnessDigest(witness.verses), rationale,
          evidenceUrl: witness.poem.sourceUrl, authorizedBy: authorization });
        await linkWitness(client, collection.id, witness, position, page, rationale);
      }
      report.push({ position, slug, count, digest: witnessDigest(witness.verses) });
    }
    for (const spec of recovered) {
      const slug = slugFor(spec.name);
      const original = await loadWitness(client, slug);
      checkLegacy(original, originals.get(slug));
      const verses = reviewedSourceVerses(original, spec);
      if (apply) {
        const witness = await recoverWitness(client, original, spec, verses);
        await archiveReviewedPoem(client, witness, { digest: witnessDigest(witness.verses), rationale: spec.rationale,
          evidenceUrl: witness.poem.sourceUrl, authorizedBy: authorization });
        await linkWitness(client, collection.id, witness, spec.position, spec.page, spec.rationale,
          spec.name === 'zuhayr' ? original.poem.id : undefined);
        if (spec.name === 'zuhayr') {
          await client.query("UPDATE poems SET completeness_status='excerpt' WHERE id=$1 AND completeness_status='complete'",
            [original.poem.id]);
        }
      }
      report.push({ position: spec.position, slug, revision: spec.revision, count: spec.count, digest: witnessDigest(verses) });
    }
    const { rows } = await client.query(`
      SELECT m.position, p.corpus_slug FROM literary_collection_members m
      JOIN poems p ON p.id=m.poem_id AND p.source_id=m.source_id
      JOIN sources s ON s.id=p.source_id WHERE m.collection_id=$1 AND m.verification_status='verified'
      AND p.verse_count>0 AND p.poet_id IS NOT NULL AND ${PUBLIC_POEM_ELIGIBILITY_SQL} ORDER BY m.position`, [collection.id]);
    if (apply && rows.map(row => row.position).join(',') !== '1,2,3,4,5,6,7') {
      throw new Error('Authorized publication did not yield exactly seven eligible positions.');
    }
    return { applied: apply, reviewed: report, eligible: rows };
  });
}

if (require.main === module) {
  require('dotenv').config();
  publishReviewedMuallaqat({ apply: process.argv.includes('--apply') })
    .then(report => console.log(JSON.stringify(report, null, 2)))
    .catch(error => { console.error(error.message); process.exitCode = 1; })
    .finally(closePool);
}

module.exports = { publishReviewedMuallaqat, sourceBlocks, recovered };
