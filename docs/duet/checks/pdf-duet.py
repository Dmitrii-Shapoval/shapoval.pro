#!/usr/bin/env python3
# Сделано Claude Duet (облачное ревью 25.12.2026). Код сайта этот файл не меняет.
# Сверяет cv.pdf и cv-classic.pdf с текстом resume-editor/resume.html:
# число страниц, заголовок, дата "updated", весь ли текст попал в PDF, ссылки, лигатуры.
# Запуск из корня репозитория:  python3 docs/duet/checks/pdf-duet.py
# Нужна библиотека pypdf (pip install pypdf). Телефоны в выводе скрыты.
import collections, html, os, re, sys, unicodedata
from pypdf import PdfReader

R = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', '..'))
src = open(os.path.join(R, 'resume-editor/resume.html'), encoding='utf-8').read()
plain = lambda s: re.sub(r'[^a-z0-9]+', '', unicodedata.normalize('NFKC', s).lower())  # лигатуры fi/fl/ff раскрываются
hide = lambda s: re.sub(r'\+?\d[\d ]{7,}\d', '<цифры>', s)
is_lig = lambda c: '\ufb00' <= c <= '\ufb06'
src_links = sorted(set(re.findall(r'href="([^"]+)"', src)))
updated = re.search(r'class="updated">([^<]+)<', src).group(1)
# куски текста: абзацы, пункты, заголовки, даты, жирные слова
# подпись Viber не считается: в старой версии вместо неё значок (classic.css задаёт ей font-size: 0)
texts = re.sub(r'<a class="viber".*?</a>', '', src)
pieces = [html.unescape(re.sub(r'<[^>]+>', ' ', p[1])).strip() for p in re.findall(r'<(p|li|h[1-4]|time|b)\b[^>]*>(.*?)</\1>', texts, re.S)]
pieces = [p for p in pieces if len(plain(p)) >= 4]
problems = 0

for name in ['cv.pdf', 'cv-classic.pdf']:
    reader = PdfReader(os.path.join(R, name))
    meta = reader.metadata or {}
    text = ''.join((page.extract_text() or '') + '\n' for page in reader.pages)
    flat = plain(text)
    links = []
    for page in reader.pages:
        for annot in page.get('/Annots') or []:
            action = annot.get_object().get('/A')
            if action and '/URI' in action:
                links.append(str(action['/URI']))
    same = lambda a, b: a.rstrip('/') == b.rstrip('/')
    sizes = sorted({(round(float(p.mediabox.width)), round(float(p.mediabox.height))) for p in reader.pages})
    print(f'== {name}')
    print(f'   страниц: {len(reader.pages)}, размер листа в пунктах: {sizes} (612x792 — US Letter, 595x842 — A4)')
    print(f'   заголовок: {meta.get("/Title")!r}, создан: {str(meta.get("/CreationDate"))[:16]}')
    ok = plain(updated) in flat
    problems += not ok
    print(f'   строка "{updated}" из resume.html есть в PDF: {"да" if ok else "НЕТ — PDF старше текста"}')
    # дословно или, если строка пересобрана (в старой версии даты и стек стоят иначе), по всем её словам
    by_words = lambda p: all(plain(w) in flat for w in re.findall(r'[^\W\d_]{3,}', unicodedata.normalize('NFKC', p)))
    lost = [p for p in pieces if plain(p) not in flat and not by_words(p)]
    problems += bool(lost)
    print(f'   кусков текста resume.html найдено в PDF: {len(pieces) - len(lost)} из {len(pieces)}')
    for piece in lost:
        print('     не найдено:', hide(piece[:90]))
    extra = [l for l in set(links) if not any(same(l, s) for s in src_links)]
    absent = [s for s in src_links if not any(same(s, l) for l in links)]
    print(f'   ссылок в PDF: {len(links)}; лишние: {[hide(l) for l in extra]}; не попали из resume.html: {[hide(l) for l in absent]}')
    print(f'   ссылка Viber: {[hide(l) for l in links if l.startswith("viber")]}')
    ligs = collections.Counter(c for c in text if is_lig(c))
    words = sorted({w.strip('.,;:()') for w in re.findall(r'\S+', text) if any(is_lig(c) for c in w)})
    print(f'   символов-лигатур в тексте PDF: {sum(ligs.values())}; слова с ними ({len(words)}): {words}')

sys.exit(1 if problems else 0)
