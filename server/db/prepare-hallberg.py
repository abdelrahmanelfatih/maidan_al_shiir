"""Prepare source-marked poems from the Gothenburg Arabic E-Book Corpus.

The audited Bayanat metadata must match the exact upstream HTML by SHA-256.
Only independently documented single-author poetry and two-half verse layouts
are imported. Ambiguous or unheaded material remains outside publication.
"""
import csv
import hashlib
import json
import re
import sys
import zipfile
from collections import Counter, defaultdict
from dataclasses import dataclass, field
from html.parser import HTMLParser
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1] / 'data/corpus/raw'
STAGED = ROOT / 'hallberg-prepared'
DOI = 'https://doi.org/10.5878/7rbh-gy93'
BAYANAT = 'https://huggingface.co/datasets/Bayanat-Labs/open-arabic-books'
VOID_TAGS = set('area base br col embed hr img input link meta param source track wbr'.split())
EXCLUDED_CLASSES = {'blockquote', 'paragraph-block', 'drafts', 'footnote', 'footnote_line',
                    'attribution', 'fp', 'copyright', 'quran'}
EXCLUDED_HEADING = re.compile(
    r'^(?:مقدمة|تقديم|تمهيد|تصدير|اهداء|تراجم|مختارات|ملحق|الباب|القسم|الفصل|قافية|'
    r'كلمة الناشر|كلمة المحقق|كلمة المحرر)(?:$|[\s:])'
)
CHAPTER_ANCHOR = re.compile(r'chapter-\d+(?:-\d+)*\.xhtml')
BARUDI_BOOK = '41969168'
BARUDI_CUE = re.compile(
    r'^(?P<description>و?قال(?:\s+.*?)?)\s*:\s*\(من\s+(?:(?:مجزوء|مشطور|منهوك)\s+)?'
    r'(?P<meter>الطويل|المديد|البسيط|الوافر|الكامل|الهزج|الرجز|الرمل|السريع|المنسرح|الخفيف|المضارع|'
    r'المقتضب|المجتث|المتقارب|المتدارك)\)\s*$'
)
INCOMPLETE = re.compile(r'(?:^|[\s(])(?:مقتطف(?:ات)?|مجزوء|[أا]بيات مختارة|من قصيدة|بعض [أا]بياتها)(?:$|[\s:)])')
CORRUPT = re.compile(r'[�\[\]{}<>]|\.{2,}|…|(?:^|\s)(?:سقط|بياض)(?:\s|$)')
MARKS = re.compile(r'[\u0610-\u061a\u064b-\u065f\u0670\u0640]')
ARABIC_LETTER = re.compile(r'[ء-غف-ي]')
PUBLIC_DOMAIN_QUOTE = 'جميع حقوق النشر الخاصة بنص العمل الاصلي خاضعة للملكية العامة'
HOLDS = {
    '20938469': 'attribution_missing_in_book_audit',    # Ḥātim: book title is not a verified author credit.
    '42841941': 'attribution_missing_in_book_audit',    # Al-Farazdaq: same issue.
    '29402020': 'multi_author_anthology',               # Al-Marzubānī is the compiler.
    '35927485': 'compiler_credit_conflicts_with_poet',
    '71924948': 'mixed_correspondence_and_verse',
    '70582947': 'mixed_prose_and_poetry',
    '40305828': 'translation_or_mixed_authorship',
    '73837197': 'anthology_and_commentary',
    '29186172': 'collection_explicitly_contains_excerpts',
    '86427138': 'attribution_missing_in_book_audit',
    '84908524': 'edition_editor_rights_unresolved',
    '27194802': 'single_epic_not_a_set_of_independent_poems',
    '82642829': 'single_verse_chronicle_not_a_set_of_independent_poems',
    '36314957': 'verse_drama_not_a_set_of_independent_poems',
    '18069316': 'single_long_poem_not_a_set_of_independent_poems',
}
# The author is styled "Poet of the Nile" on this title page.
DISPLAY_NAMES = {'63795362': 'حافظ إبراهيم'}
PERIODS = {'94737393': 'abbasid'}
AUTHORITIES = {
    '39182749': ('خليل شيبوب', 1951, 'https://poetry.dct.gov.ae/poets/2240-خليل-شيبوب'),
    '59424964': ('نبوية موسى', 1951, 'https://wmf.org.eg/en/projects/remembering-pioneering-women/'),
    '75941839': ('محمد توفيق علي', 1937, 'https://poetry.dct.gov.ae/poets/1352-محمد-توفيق-علي')
}


def clean(text):
    return ' '.join(text.replace('\u200e', '').replace('\u200f', '').split())


def key(text):
    return clean(MARKS.sub('', text).translate(str.maketrans('أإآٱى', 'ااااي')))


@dataclass
class Element:
    tag: str
    attrs: dict = field(default_factory=dict)
    children: list = field(default_factory=list)

    @property
    def classes(self):
        return set((self.attrs.get('class') or '').split())

    def elements(self):
        return [child for child in self.children if isinstance(child, Element)]

    def text(self, strip_refs=False):
        if strip_refs and self.tag == 'sup':
            # Skip only superscripts linking to an identified editorial footnote.
            links = self.elements()
            if len(links) == 1 and links[0].tag == 'a' and '#ftn.' in (links[0].attrs.get('href') or ''):
                return ''
        return ''.join(child if isinstance(child, str) else child.text(strip_refs) for child in self.children)


class Tree(HTMLParser):
    def __init__(self, html):
        super().__init__(convert_charrefs=True)
        self.root = Element('document')
        self.stack = [self.root]
        self.feed(html)
        self.close()

    def handle_starttag(self, tag, attrs):
        node = Element(tag, dict(attrs))
        self.stack[-1].children.append(node)
        if tag not in VOID_TAGS:
            self.stack.append(node)

    def handle_startendtag(self, tag, attrs):
        self.handle_starttag(tag, attrs)
        if tag not in VOID_TAGS:
            self.handle_endtag(tag)

    def handle_endtag(self, tag):
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                break

    def handle_data(self, data):
        self.stack[-1].children.append(data)


def blocks(root, context=None, filtered=False):
    # Use explicit EPUB chapter IDs; a typographic heading or a poetry
    # container without a chapter does not establish a complete poem.
    context = {'chapter': None, 'headings': []} if context is None else context
    filtered = filtered or root.tag == 'blockquote' or bool(root.classes & EXCLUDED_CLASSES)
    anchor = root.attrs.get('id') or ''
    if not filtered and root.tag == 'span' and CHAPTER_ANCHOR.fullmatch(anchor):
        context['chapter'] = anchor
        context['headings'] = []
    if root.tag == 'h1' and 'title' in root.classes and not filtered:
        context['headings'].append(clean(root.text(strip_refs=True)))
    if root.classes & {'poetry_container', 'peotry_one_line', 'poetry_one_line'}:
        titles = context['headings']
        title = titles[0] if len(titles) == 1 else None
        intro = any(EXCLUDED_HEADING.search(key(heading)) for heading in titles)
        yield root, context['chapter'], title, ('quoted_or_front_matter' if filtered or intro else None)
        return
    for child in root.elements():
        yield from blocks(child, context, filtered)


def barudi_boundaries(root):
    """Map each independently bounded al-Barudi block to its printed rubric."""
    body = next((node for html in root.elements() if html.tag == 'html'
                 for node in html.elements() if node.tag == 'body'), None)
    if body is None:
        return {}

    def chapter_marker(node):
        children = node.elements()
        return (node.tag == 'p' and len(children) == 1 and children[0].tag == 'span'
                and CHAPTER_ANCHOR.fullmatch(children[0].attrs.get('id') or '') and not clean(node.text()))

    def rubric(node):
        return node.tag == 'p' and BARUDI_CUE.fullmatch(key(node.text(strip_refs=True)))

    direct = body.elements()
    in_rhyme_chapter = False
    confirmed = {}
    for index, node in enumerate(direct):
        if node.tag == 'h1':
            in_rhyme_chapter = bool(index and chapter_marker(direct[index - 1])
                                    and 'title' in node.classes and key(node.text()).startswith('قافية '))
        if not in_rhyme_chapter or 'poetry_container' not in node.classes or index == 0:
            continue
        previous_rubric = rubric(direct[index - 1])
        if not previous_rubric or INCOMPLETE.search(previous_rubric['description']):
            continue
        # An adjacent verse block or intervening prose might be a continuation.
        following = direct[index + 1] if index + 1 < len(direct) else None
        if following is None or chapter_marker(following) or rubric(following):
            confirmed[id(node)] = (previous_rubric['meter'], clean(direct[index - 1].text(strip_refs=True)))
    return confirmed


def print_barudi_meter_evidence():
    """Read the already approved archive member, without staging or importing poems."""
    manifest = json.loads((ROOT.parent / 'openiti-acquisition-manifest.json').read_text(encoding='utf8'))
    book = manifest['additionalSources']['hallberg']['books'][BARUDI_BOOK]
    if book['status'] != 'processed':
        raise ValueError('Hallberg witness has not been approved')
    with zipfile.ZipFile(ROOT / 'hallberg-2024-145-html.zip') as archive:
        payload = archive.read(f'corpus-html/{BARUDI_BOOK}.html')
    digest = hashlib.sha256(payload).hexdigest()
    if digest != book['sourceSha256']:
        raise ValueError('Hallberg witness checksum differs from the acquisition manifest')
    root = Tree(payload.decode('utf8')).root
    rubrics = barudi_boundaries(root)
    evidence = []
    for index, (block, chapter, title, _) in enumerate(blocks(root), start=1):
        if id(block) not in rubrics or not chapter or not key(title or '').startswith('قافية '):
            continue
        reason, extracted = extract_block(block, None, use_incipit=True)
        if not reason:
            meter, label = rubrics[id(block)]
            _, verses = extracted
            evidence.append({
                'slug': f'hallberg-hindawi-{BARUDI_BOOK}-block-{index:04d}',
                'meter': meter, 'label': label, 'sha256': digest,
                'locator': f'{book["sourceUrl"]}#{chapter}; block {index:04d}',
                'verses': verses
            })
    print(json.dumps(evidence))


def extract_block(block, title, *, use_incipit=False):
    items = block.elements()
    if block.tag not in {'section', 'div'} or 'line' not in block.classes or not items or (not title and not use_incipit):
        return 'unverified_poem_boundary', None
    if items[0].tag == 'h4':
        if use_incipit or key(items[0].text(strip_refs=True)) != key(title):
            return 'chapter_and_poetry_titles_differ', None
        items = items[1:]
    if not use_incipit and (not ARABIC_LETTER.search(title) or INCOMPLETE.search(title) or CORRUPT.search(title)):
        return 'ambiguous_title_or_excerpt', None
    if any(isinstance(child, str) and child.strip() for child in block.children):
        return 'mixed_direct_content', None
    verses = []
    for row in items:
        halves = row.elements()
        if row.tag != 'div' or len(halves) != 2 or any(half.tag != 'div' for half in halves):
            return 'unverified_hemistich_layout', None
        if any(isinstance(child, str) and child.strip() for child in row.children):
            return 'mixed_direct_content', None
        # Reject non-editorial inline elements that can encode lacunae,
        # alternative readings, footnote prose or more than one verse.
        for half in halves:
            for inline in half.elements():
                if inline.tag in {'em', 'strong', 'b', 'i'} and not inline.elements():
                    continue
                if inline.tag == 'span' and not clean(inline.text()) and inline.attrs.get('id'):
                    continue
                if inline.tag == 'sup' and not clean(inline.text(strip_refs=True)):
                    continue
                return 'unrecognized_inline_markup', None
        sadr, ajuz = (clean(half.text(strip_refs=True)) for half in halves)
        if any(not ARABIC_LETTER.search(text) or CORRUPT.search(text) or re.search(r'\d', text)
               for text in (sadr, ajuz)):
            return 'unusable_hemistich_text', None
        verses.append(dict(verseOrder=len(verses)+1, unitType='bayt', sadr=sadr, ajuz=ajuz))
    if len(verses) < 2:
        return 'fewer_than_two_verified_verses', None
    return None, (verses[0]['sadr'] if use_incipit else title, verses)


def authority_years():
    data = defaultdict(set)
    with (ROOT / 'bayanat.jsonl').open(encoding='utf8') as stream:
        for line in stream:
            row = json.loads(line)
            if row.get('author') and row.get('year'):
                data[key(row['author'])].add(int(row['year']))
    return data


def rights_rows():
    checksums = (ROOT / 'hallberg-bayanat-sums').read_text(encoding='utf8').splitlines()
    expected = next(line.split()[0] for line in checksums if line.endswith('data/metadata/part-00000.parquet'))
    file = ROOT / 'hallberg-bayanat-rights.parquet'
    if hashlib.sha256(file.read_bytes()).hexdigest() != expected:
        raise ValueError('Bayanat rights metadata checksum mismatch')
    with duckdb.connect() as db:
        cursor = db.execute('select * from read_parquet(?)', [str(file)])
        fields = [field[0] for field in cursor.description]
        return {row[fields.index('hindawi_id')]: dict(zip(fields, row)) for row in cursor.fetchall()}


def prepare_book(book, rights, archive, authorities):
    book_id = book['booknr'].zfill(8)
    stats = {'bookId': book_id, 'title': book['title'], 'status': 'held', 'held': None}
    if book['translation'] != 'FALSE':
        stats['held'] = 'translation_out_of_scope'
        return stats
    if not rights or rights['license_decision'] != 'text_public_domain' or rights['original_text_status'] != 'public-domain':
        stats['held'] = 'no_matching_public_domain_audit'
        return stats
    if book_id in HOLDS:
        stats['held'] = HOLDS[book_id]
        return stats
    authors = [credit for credit in rights['credits'] if credit['role'] == 'author']
    if len(authors) != 1 or key(authors[0]['name']) not in {key(book['author']), key('شاعر النيل ' + book['author'])}:
        stats['held'] = 'single_author_identity_not_corroborated'
        return stats
    author = authors[0]
    poet = DISPLAY_NAMES.get(book_id, clean(book['author']))
    authority = AUTHORITIES.get(book_id)
    year_values = authorities.get(key(poet), set()) | ({author['death_year']} if author['death_year'] else set())
    if authority and key(authority[0]) == key(author['name']):
        year_values.add(authority[1])
    if len(year_values) != 1 or next(iter(year_values)) > 1955:
        stats['held'] = 'author_date_or_reuse_needs_review'
        return stats
    if rights['original_year'] and rights['original_year'] > 1955:
        stats['held'] = 'edition_after_public_domain_cutoff'
        return stats
    member = 'corpus-html/' + book['booknr'] + '.html'
    expected_evidence = 'https://www.hindawi.org/books/' + book_id + '/'
    if rights['book_url'] != expected_evidence:
        stats['held'] = 'edition_url_mismatch'
        return stats
    payload = archive.read(member)
    digest = hashlib.sha256(payload).hexdigest()
    if digest != rights['source_file_sha256']:
        stats['held'] = 'upstream_html_hash_mismatch'
        return stats
    root = Tree(payload.decode('utf8')).root
    def has_colophon(node):
        if 'copyright' in node.classes:
            return PUBLIC_DOMAIN_QUOTE in key(node.text())
        return any(has_colophon(child) for child in node.elements())

    if PUBLIC_DOMAIN_QUOTE not in key(rights['license_quote'] or '') or not has_colophon(root):
        stats['held'] = 'unverified_text_licence_statement'
        return stats
    slug = 'hallberg-hindawi-' + book_id
    name = 'Hindawi — ' + book['title']
    license_name = 'Public domain (original text); CC BY 4.0 (digital edition and corpus formatting)'
    design_license = 'https://creativecommons.org/licenses/by/4.0/'
    credits = '; '.join(credit['role'] + ': ' + credit['name'] for credit in rights['credits'])
    attribution = f'{credits}; Hindawi Foundation; Andreas Hallberg, University of Gothenburg, Arabic E-Book Corpus v1 ({DOI}). Colophon cross-check: Bayanat Labs Open Arabic Books ({BAYANAT}).'
    if authority:
        attribution += f' Author-date corroboration: {authority[2]}.'
    note = f'Verses separated using the original HTML structure. Front matter, commentary, quotations and editorial footnotes not imported. Edition formatting: {design_license}. Publisher colophon: {rights["license_quote"]}'
    edition = f'Hindawi {book_id}; The Arabic E-Book Corpus v1; book edition {book["pubdate"]}'
    poems = []
    rejections = Counter()
    chapter_counts = Counter()
    identified_blocks = list(blocks(root))
    barudi_blocks = barudi_boundaries(root) if book_id == BARUDI_BOOK else {}
    for _, chapter, _, reason in identified_blocks:
        if chapter and reason is None:
            chapter_counts[chapter] += 1
    for index, (block, chapter, title, reason) in enumerate(identified_blocks, start=1):
        if id(block) in barudi_blocks and chapter and title and key(title).startswith('قافية '):
            reason, extracted = extract_block(block, None, use_incipit=True)
        elif reason is None:
            if not chapter or chapter_counts[chapter] != 1 or key(title or '') == key(book['title']):
                reason = 'unverified_poem_boundary'
            else:
                reason, extracted = extract_block(block, title)
        if reason:
            rejections[reason] += 1
            continue
        title, verses = extracted
        poems.append({
            'corpusSlug': f'{slug}-block-{index:04d}', 'title': title, 'poet': poet,
            'literaryPeriod': PERIODS.get(book_id, 'nahda'),
            'sourceName': name, 'sourceUrl': expected_evidence, 'sourceEdition': edition + '; EPUB ' + chapter,
            'reusePermission': license_name, 'reuseClass': 'commercial_reusable',
            'attributionNotes': attribution + ' ' + note,
            'provenanceStatus': 'verified_historical', 'copyrightStatus': 'public_domain',
            'completenessStatus': 'complete', 'verses': verses
        })
    stats.update(status='prepared' if poems else 'held', held=None if poems else 'no_verified_standalone_poems',
                 extracted=len(poems), rejections=dict(rejections), sourceUrl=expected_evidence,
                 sourceSha256=digest, originalTextRights=rights['license_quote'],
                 authorityDeathYear=next(iter(year_values)))
    if poems:
        # A versioned preparation cache is not public; the common importer
        # still performs acceptance, rights checks and global deduplication.
        source = {'slug': slug, 'name': name, 'url': expected_evidence, 'license': license_name,
                  'attribution': attribution, 'notes': note, 'reuseClass': 'commercial_reusable'}
        (STAGED / (book_id + '.json')).write_text(json.dumps({'source': source, 'poems': poems}, ensure_ascii=False), encoding='utf8')
    return stats


def main():
    STAGED.mkdir(exist_ok=True)
    with (ROOT / 'hallberg-2024-145-metadata.tsv').open(encoding='utf-8-sig') as stream:
        poetry = [row for row in csv.DictReader(stream, delimiter='\t') if row['category'] == 'poetry']
    rights = rights_rows()
    authorities = authority_years()
    with zipfile.ZipFile(ROOT / 'hallberg-2024-145-html.zip') as archive:
        books = [prepare_book(book, rights.get(book['booknr']), archive, authorities) for book in poetry]
    (STAGED / 'report.json').write_text(json.dumps(books, ensure_ascii=False, indent=2), encoding='utf8')
    print(json.dumps({'books': len(books), 'prepared': sum(book['status'] == 'prepared' for book in books),
                      'extracted': sum(book.get('extracted', 0) for book in books),
                      'holds': Counter(book['held'] for book in books if book['held'])}, ensure_ascii=False))


if __name__ == '__main__':
    if sys.argv[1:] == ['--barudi-meter-evidence']:
        print_barudi_meter_evidence()
    else:
        main()

