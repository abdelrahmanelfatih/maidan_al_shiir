import hashlib
import importlib.util
import sys
import unittest
from pathlib import Path
from types import SimpleNamespace

path = Path(__file__).resolve().parents[1] / 'server/db/prepare-hallberg.py'
spec = importlib.util.spec_from_file_location('prepare_hallberg', path)
hallberg = importlib.util.module_from_spec(spec)
sys.modules[spec.name] = hallberg
spec.loader.exec_module(hallberg)

HEADING = '<p><span id="chapter-1-4.xhtml"></span></p><h1 class="title center">عنوان مستقل</h1>'
VERSE_BLOCK = '''<div class="poetry_container line">
<div><div>بيت صحيح<sup><a href="#chapter-1-4.xhtml#ftn.3">٣</a></sup></div><div>عجز واضح</div></div>
<div><div>بيت ثان</div><div>عجز آخر</div></div></div>'''


class HallbergExtraction(unittest.TestCase):
    def test_anchored_chapter_and_two_halves(self):
        [(block, anchor, title, reason)] = hallberg.blocks(hallberg.Tree(HEADING + VERSE_BLOCK).root)
        self.assertEqual(anchor, 'chapter-1-4.xhtml')
        self.assertIsNone(reason)
        error, (_, verses) = hallberg.extract_block(block, title)
        self.assertIsNone(error)
        self.assertEqual(verses[0]['sadr'], 'بيت صحيح')
        self.assertEqual(verses[1]['verseOrder'], 2)

    def test_quotation_and_front_matter_are_not_standalone_poems(self):
        for source in (HEADING + '<blockquote>' + VERSE_BLOCK + '</blockquote>',
                       HEADING.replace('عنوان مستقل', 'مقدمة المؤلف') + VERSE_BLOCK):
            [(_, _, _, reason)] = hallberg.blocks(hallberg.Tree(source).root)
            self.assertEqual(reason, 'quoted_or_front_matter')

    def test_competing_heading_or_single_hemistich_is_not_repaired(self):
        competing = VERSE_BLOCK.replace('<div class="poetry_container line">',
                                        '<section class="poetry_container line"><h4>قسم من مطولة</h4>', 1)
        [node] = hallberg.Tree(competing).root.elements()
        self.assertEqual(hallberg.extract_block(node, 'عنوان مستقل')[0], 'chapter_and_poetry_titles_differ')
        [node] = hallberg.Tree(VERSE_BLOCK.replace('<div>عجز واضح</div>', '')).root.elements()
        self.assertEqual(hallberg.extract_block(node, 'عنوان مستقل')[0], 'unverified_hemistich_layout')

    def test_multiple_poetry_blocks_under_one_chapter_stay_held(self):
        payload = (f'<div class="copyright">{hallberg.PUBLIC_DOMAIN_QUOTE}</div>' +
                   HEADING + VERSE_BLOCK + VERSE_BLOCK).encode()
        book = dict(booknr='99000001', title='مجموعة', author='شاعر', translation='FALSE', pubdate='2024')
        evidence = dict(license_decision='text_public_domain', original_text_status='public-domain',
                        credits=[dict(name='شاعر', role='author', death_year=1937)],
                        original_year=1927, book_url='https://www.hindawi.org/books/99000001/',
                        source_file_sha256=hashlib.sha256(payload).hexdigest(),
                        license_quote=hallberg.PUBLIC_DOMAIN_QUOTE)
        archive = SimpleNamespace(read={'corpus-html/99000001.html': payload}.__getitem__)
        result = hallberg.prepare_book(book, evidence, archive, {})
        self.assertEqual(result['extracted'], 0)
        self.assertEqual(result['rejections'], {'unverified_poem_boundary': 2})

    def test_barudi_requires_both_boundaries_and_uses_incipit(self):
        header = HEADING.replace('عنوان مستقل', 'قافية الباء')
        rubric = '<p>وقال مادحًا: (من مجزوء الكامل)</p>'
        next_chapter = '<p><span id="chapter-1-5.xhtml"></span></p>'
        root = hallberg.Tree('<html><body>' + header + rubric + VERSE_BLOCK + rubric +
                             VERSE_BLOCK + next_chapter + '</body></html>').root
        candidates = hallberg.barudi_boundaries(root)
        self.assertEqual(len(candidates), 2)
        for block, *_ in hallberg.blocks(root):
            self.assertIn(id(block), candidates)
            self.assertEqual(candidates[id(block)][0], 'الكامل')
            reason, (title, _) = hallberg.extract_block(block, None, use_incipit=True)
            self.assertIsNone(reason)
            self.assertEqual(title, 'بيت صحيح')

        for ambiguous in (rubric + VERSE_BLOCK + VERSE_BLOCK,
                          '<p>وقال من قصيدة: (من الكامل)</p>' + VERSE_BLOCK,
                          '<p>وقيل: (من الكامل)</p>' + VERSE_BLOCK):
            root = hallberg.Tree('<html><body>' + header + ambiguous + next_chapter + '</body></html>').root
            self.assertEqual(hallberg.barudi_boundaries(root), {})


if __name__ == '__main__':
    unittest.main()
