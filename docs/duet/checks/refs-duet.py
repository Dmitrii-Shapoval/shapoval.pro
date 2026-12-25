#!/usr/bin/env python3
# Сделано Claude Duet (облачное ревью 25.12.2026). Код сайта этот файл не меняет.
# Проверяет, что все файлы, на которые ссылаются страницы, стили и скрипты сайта, есть в репозитории.
# Заодно печатает файлы, на которые никто не ссылается, и одинаковые файлы.
# Запуск из корня репозитория:  python3 docs/duet/checks/refs-duet.py
# Нужен только Python 3. Код выхода 1, если какой-то ссылки нет.
import hashlib, os, posixpath, re, subprocess, sys
from urllib.parse import unquote

R = os.path.abspath(sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', '..', '..'))
PAGES = ['index.html', 'cv.html', 'legacy/index.html', 'legacy/cv.html', 'resume-editor/editor/editor.html']
OUTSIDE = re.compile(r'^(https?:|mailto:|tel:|viber:|data:|javascript:|#|//)')
# пути вне репозитория, которые встречаются в start.mjs (значок на Linux, папки Chrome)
NOT_REPO = re.compile(r'icons/hicolor|applications/|mime/packages|\.config/|Google/Chrome|Microsoft/Edge|^/usr/|^/snap/|^/Applications')
missing, used = [], set()


def resolve(base, ref):
    ref = unquote(ref.split('#')[0].split('?')[0])
    return ref.lstrip('/') if ref.startswith('/') else posixpath.normpath(posixpath.join(posixpath.dirname(base), ref))


def there(path):
    full = os.path.join(R, path)
    if os.path.isfile(full):
        return path
    if os.path.isdir(full) and os.path.isfile(os.path.join(full, 'index.html')):
        return posixpath.join(path, 'index.html')
    if os.path.isfile(full + '.html'):  # GitHub Pages отдаёт /cv из cv.html
        return path + '.html'
    return None


def note(bases, ref, kind, source, report=True):
    if not ref or OUTSIDE.match(ref) or not ref.split('#')[0].split('?')[0]:
        return
    for base in bases:
        found = there(resolve(base, ref))
        if found:
            used.add(found)
            return
    if report:
        missing.append(f'{source}: {kind} -> {ref}')


for page in PAGES:
    html = open(os.path.join(R, page), encoding='utf-8', errors='replace').read()
    html = re.sub(r'<!--(?!\[if).*?-->', '', html, flags=re.S)
    # сервер редактора отдаёт editor.html по адресу "/", корень у него — папка resume-editor
    bases = ['resume-editor/x'] if page.endswith('editor.html') else [page]
    for m in re.finditer(r'\b(?:href|src)\s*=\s*"([^"]*)"', html):
        note(bases, m.group(1), 'href/src', page)
    for m in re.finditer(r'\b(?:srcset|imagesrcset)\s*=\s*"([^"]*)"', html):
        for part in m.group(1).split(','):
            note(bases, part.strip().split(' ')[0], 'srcset', page)
    for m in re.finditer(r'content="((?:\.\./)?(?:images|favicons)/[^"]+)"', html):
        note(bases, m.group(1), 'meta content', page)

tracked = [l for l in subprocess.run(['git', '-C', R, 'ls-files'], capture_output=True, text=True).stdout.split('\n') if l]
own = [f for f in tracked if not f.startswith(('legacy/libraries/pdfjs-2.4/', 'docs/duet/'))]

for css in [f for f in own if f.endswith('.css')]:
    text = re.sub(r'/\*.*?\*/', '', open(os.path.join(R, css), encoding='utf-8', errors='replace').read(), flags=re.S)
    for m in re.finditer(r'url\(\s*["\']?([^"\')]+)["\']?\s*\)', text):
        note([css], m.group(1), 'css url()', css)

# имена файлов в своих скриптах: путь ищется от самого скрипта, от корня сайта и от папки редактора
for js in ['script.js', 'viewer.js', 'common.js', 'legacy/js/main.js', 'resume-editor/start.mjs', 'resume-editor/editor/editor.js', 'resume-editor/editor/classic.js']:
    text = open(os.path.join(R, js), encoding='utf-8').read()
    for m in re.finditer(r'''["'`](\.{0,2}/?[\w./-]+\.(?:pdf|js|mjs|css|webp|jpg|png|svg|html|vcf|ttf|woff2?))["'`]''', text):
        ref = m.group(1)
        if NOT_REPO.search(ref) or ref.startswith('/'):
            continue
        # имя без папки может быть не файлом, а именем для скачивания: такое только отмечаем как использованное
        note([js, 'x', 'resume-editor/x', 'legacy/x'], ref, 'строка в скрипте', js, report='/' in ref)

print(f'Ссылок на отсутствующие файлы: {len(missing)}')
for line in missing:
    print('  НЕТ ФАЙЛА  ' + line)

service = {'.htaccess', '.nojekyll', '.gitignore', 'CNAME', 'README.md', 'robots.txt', 'sitemap.xml', 'resume-editor/README.md', 'vendor/pdfjs/LICENSE'}
print('\nФайлы, на которые не ссылается ни страница, ни стиль, ни скрипт (служебные не показаны):')
for f in own:
    if f not in used and f not in PAGES and f not in service and not f.endswith(('.js', '.mjs', '.sh', '.command', '.cmd')):
        print(f'  {f}  ({os.path.getsize(os.path.join(R, f))} байт)')

print('\nОдинаковые файлы:')
by_hash = {}
for f in own:
    data = open(os.path.join(R, f), 'rb').read()
    if data:
        by_hash.setdefault(hashlib.md5(data).hexdigest(), []).append(f)
for files in by_hash.values():
    if len(files) > 1:
        print('  ' + '  ==  '.join(files))

sys.exit(1 if missing else 0)
