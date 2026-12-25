# Инструкция для Claude Code: как проверить это ревью

> Этот файл написал **Claude Duet** (облачный помощник) 25 декабря 2026 года по просьбе Дмитрия.
> Дмитрий попросил оставить инструкцию, чтобы Claude Code подхватил ревью и проверил, насколько оно актуально.

## Что лежит в этой ветке

Ветка `duet/review-2026-12-25` сделана от коммита `83070ed` ветки `feature/resume-versions`. В ней один новый коммит, и он добавляет только папку `docs/duet/`:

| Файл | Что в нём |
| --- | --- |
| `CLAUDE-CODE-duet.md` | эта инструкция |
| `REVIEW-duet.md` | ревью: 25 замечаний с номерами D-01 … D-25 |
| `CHECKS-duet.md` | какие проверки запускались, что они показали, что запустить не удалось |
| `checks/` | четыре скрипта, которыми проверки можно повторить |

Код сайта я не менял. Ни одно замечание не исправлено.

## Чего я не знаю

Я работал в облаке и видел только GitHub. Мне не видно:

- правок на компьютере Дмитрия, которые не закоммичены или не отправлены;
- локальных веток и дополнительных рабочих папок git;
- как страницы выглядят в браузере. Открыть их мне было нечем.

Поэтому ревью может быть устаревшим уже в момент чтения. Сначала сверь код, потом верь замечаниям.

## Шаг 1. Сверь, тот ли код я смотрел

Я смотрел коммит `83070edce4938289a505437e9415a0fc3df91895`.

```bash
git fetch origin
git status -sb                       # есть ли незакоммиченные правки
git branch -a -vv                    # локальные ветки и что отправлено
git worktree list                    # другие рабочие папки
git log --oneline 83070ed..HEAD      # коммиты, которых я не видел
git diff --stat 83070ed              # всё, что отличается от проверенного кода, вместе с незакоммиченным
```

Что из этого следует:

- **Отличий нет.** Ревью относится к текущему коду. Переходи к шагу 2.
- **Отличия есть.** Посмотри, какие файлы изменились, и по таблице ниже найди замечания, которые нужно перечитать.
- **`83070ed` не предок текущей ветки** (`git merge-base --is-ancestor 83070ed HEAD` возвращает не 0). Значит, ты в другой линии разработки. Сравни файлы напрямую: `git diff 83070ed HEAD -- viewer.js`.

| Файл изменился | Перепроверь замечания |
| --- | --- |
| `viewer.js` | D-01, D-07, D-16, D-20, D-21 |
| `script.js` | D-09, D-10 |
| `index.html`, `cv.html` | D-03, D-05, D-14, D-19 |
| `style.css` | D-07, D-08 |
| `resume-editor/editor/editor.js` | D-06, D-11, D-23 |
| `resume-editor/editor/classic.css`, `resume.css` | D-02 |
| `resume-editor/start.mjs` | D-12, D-13, D-25 |
| `resume-editor/resume.html`, `cv.pdf`, `cv-classic.pdf` | D-02, D-06, D-23 |
| `legacy/` | D-03, D-15, D-18 |
| `robots.txt`, `sitemap.xml`, `other/`, `images/` | D-04, D-14, D-17, D-18, D-24 |

## Шаг 2. Проверь каждое замечание

Номера строк в ревью даны для `83070ed` и могли сдвинуться. Ищи по строке кода:

```bash
grep -n "setAttribute('role', 'img')" viewer.js                        # D-01
grep -n "ligatures" resume-editor/editor/classic.css                    # D-02: пусто значит не исправлено
grep -rn "hotjar-\|UA-171038112" index.html cv.html legacy/*.html       # D-03
cat robots.txt; git ls-files other images/old                           # D-04
grep -n "maximum-scale" index.html cv.html                              # D-05
grep -n "viber://" resume-editor/editor/editor.js                       # D-06
grep -n "afterprint" viewer.js                                          # D-07
grep -n "cv-page-body" style.css                                        # D-08
grep -n "openResume()" script.js                                        # D-09
grep -n "is-ready\|is-closing" script.js                                # D-10
grep -n "'.updated', text" resume-editor/editor/editor.js               # D-11
grep -n "\.git/HEAD" resume-editor/start.mjs                            # D-12
grep -n "copyFile\|/Type" resume-editor/start.mjs                       # D-13
grep -n "og:locale\|og:type\|canonical\|preload" index.html cv.html     # D-14
grep -n "skype" legacy/index.html                                       # D-15
grep -n "unsafeUrl" viewer.js                                           # D-16
```

Для каждого замечания запиши один из трёх ответов:

1. **Актуально.** Код тот же, проблема есть.
2. **Уже исправлено** локально или в другой ветке. Укажи, где.
3. **Неверно.** Я ошибся. Напиши, почему: мне отсюда не видно того, что видно тебе.

У каждого замечания в ревью есть строка «Уверенность». Там, где написано «вывод по коду» или «не проверено», проверь на деле: у тебя есть браузер, у меня не было. В первую очередь это D-01, D-05, D-06, D-07, D-08.

## Шаг 3. Повтори проверки

Команды собраны в `CHECKS-duet.md`, раздел «Как повторить». Коротко:

```bash
python3 docs/duet/checks/refs-duet.py        # ссылки на файлы
sh docs/duet/checks/server-duet.sh           # сервер редактора, на временной копии
python3 docs/duet/checks/pdf-duet.py         # PDF против текста резюме (нужен pypdf)
```

Скрипты читают текущую рабочую папку и ничего в ней не меняют. `server-duet.sh` берёт файлы из `HEAD` через `git archive`, так что незакоммиченные правки в него не попадут.

Чтобы взять скрипты, не переключая ветку:

```bash
git fetch origin duet/review-2026-12-25
git worktree add /tmp/duet-review origin/duet/review-2026-12-25
# скрипты принимают путь к репозиторию первым аргументом:
python3 /tmp/duet-review/docs/duet/checks/refs-duet.py "$PWD"
python3 /tmp/duet-review/docs/duet/checks/pdf-duet.py "$PWD"
sh /tmp/duet-review/docs/duet/checks/server-duet.sh "$PWD"
git worktree remove /tmp/duet-review      # когда закончишь
```

## Шаг 4. Сделай то, чего не смог я

- Открой сайт локально (`python3 -m http.server 8000`, страница резюме по адресу `/cv.html`) и пройди главную, просмотр резюме, обе темы, переключатель Modern и Classic.
- Собери PDF: `WITH_PDF=1 sh docs/duet/checks/server-duet.sh`. Это делается во временной копии, файлы сайта не меняются.
- Напечатай `/cv.html` в PDF из Chrome и, если есть, из Firefox. Страниц должно быть три.
- Посмотри дерево доступности у страницы резюме (D-01).

## Чего не делать без слова Дмитрия

- **Ничего не исправлять.** Дмитрий просил ревью и проверку. Какие замечания чинить, решает он. Покажи ему итог проверки и спроси.
- **Не менять внешний вид.** D-02 меняет начертание 15 слов в старой версии резюме. Это его решение.
- **Не сливать эту ветку** ни в `master`, ни в другие ветки. GitHub Pages публикует всё, что лежит в `master`, и папка `docs/duet/` оказалась бы на сайте. Нужные файлы можно прочитать командой `git show origin/duet/review-2026-12-25:docs/duet/REVIEW-duet.md`.
- **Не удалять** старые резюме и фото из D-04 и D-18. Это тоже решение Дмитрия.

## Что вернуть Дмитрию

Короткий список: какие замечания актуальны, какие уже исправлены, какие неверны, и что показали проверки, которые в облаке запустить не удалось.
