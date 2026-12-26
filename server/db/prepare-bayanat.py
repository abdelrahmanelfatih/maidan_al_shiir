"""Download and verify the eight works-pd-core shards. Requires Python 3 and duckdb."""
import hashlib
import json
import re
import urllib.request
from pathlib import Path

import duckdb

ROOT = Path(__file__).resolve().parents[1] / 'data/corpus/raw'
BASE = 'https://huggingface.co/datasets/Bayanat-Labs/arabic-wikisource-pd/resolve/main/'


def shards():
    ROOT.mkdir(parents=True, exist_ok=True)
    manifest = ROOT / 'bay-sums'
    if not manifest.exists():
        urllib.request.urlretrieve(BASE + 'SHA256SUMS', manifest)
    hashes = {line.split()[1]: line.split()[0] for line in manifest.read_text().splitlines()}
    for i in range(8):
        name = f'data/works-pd-core/train-{i:05}-of-00008.parquet'
        path = ROOT / f'bay{i}.parquet'
        if not path.exists() or hashlib.sha256(path.read_bytes()).hexdigest() != hashes[name]:
            urllib.request.urlretrieve(BASE + name, path)
        if hashlib.sha256(path.read_bytes()).hexdigest() != hashes[name]:
            raise ValueError(f'Invalid checksum for {name}')
        yield str(path)


def letters(text):
    return re.sub('[^ء-غف-ي]', '', text)


def prepare():
    files = list(shards())
    rows = duckdb.execute("""
        SELECT id,title,author,author_qid,author_death_year,url,history_url,
               source_pages[1].revision_id,poetry_lines,text_raw,categories,near_dup_group
        FROM read_parquet(?) WHERE tier='works-pd-core' AND genre='poetry'
          AND NOT is_translation AND pd_rule='all-died-by-1955'
          AND latest_death_year <= 1955 AND source_license='CC BY-SA 4.0'
          AND n_chapters=1 AND n_source_pages=1 AND len(poetry_lines)>0
          AND author IS NOT NULL AND author_death_year IS NOT NULL
        ORDER BY len(poetry_lines) DESC,id
    """, [files])
    count = 0
    with (ROOT / 'bayanat.jsonl').open('w', encoding='utf8') as out:
        while batch := rows.fetchmany(250):
            for key,title,author,qid,year,url,history,revision,lines,raw,cats,group in batch:
                if not revision or not url.startswith('https://ar.wikisource.org/wiki/'):
                    continue
                if re.match(r'^(ديوان |قافية |مجموعة |قصائد )', title):
                    continue
                # Require a single uninterrupted block, with no other passages omitted.
                prefix, sep, tail = raw.partition('\n'.join(lines))
                if not sep or tail.strip() or len(prefix.strip().splitlines()) > 1:
                    continue
                if prefix.strip() and letters(prefix) not in (letters(title), letters(lines[0].split('\t')[0]), letters(author)):
                    continue
                if any(line.count('\t') != 1 or not all(map(letters, line.split('\t'))) for line in lines):
                    continue
                partial = bool(re.search(r'مقتطف|غير مكتمل|ناقصة|مختارات|أبيات من|مقطع من|\.{3}|…', title+' '+str(cats)+' '+raw))
                record = dict(key=key,title=title,author=author,qid=qid,year=year,url=url,
                              history=history,revision=revision,lines=lines,group=group,
                              complete=not partial and len(lines)>1)
                out.write(json.dumps(record, ensure_ascii=False)+'\n')
                count += 1
    print('Verified single-page poems:', count)


if __name__ == '__main__':
    prepare()
