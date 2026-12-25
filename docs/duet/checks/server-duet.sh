#!/bin/sh
# Сделано Claude Duet (облачное ревью 25.12.2026). Код сайта этот файл не меняет.
# Проверяет локальный сервер редактора резюме (resume-editor/start.mjs): что он отдаёт,
# что не отдаёт и кто может в него писать. Работает на временной копии репозитория,
# ваши resume.html, PDF и sitemap.xml не трогает. Окно редактора не открывает.
# Запуск из корня репозитория:  sh docs/duet/checks/server-duet.sh
# Другой репозиторий можно указать первым аргументом:  sh server-duet.sh /путь/к/shapoval.pro
# Проверяется то, что закоммичено (HEAD): незакоммиченные правки в копию не попадают.
# Нужны git, node 18+ и curl. С WITH_PDF=1 ещё делает оба PDF во временной копии (нужен Chrome, около минуты).
set -u
REPO=${1:-$(cd "$(dirname "$0")/../../.." && pwd)}
WORK=$(mktemp -d)
PORT=${PORT:-47991}
O="http://127.0.0.1:$PORT"
BODY="$WORK/body.out"
passed=0; failed=0
trap 'kill $ALIVE $SERVER 2>/dev/null; rm -rf "$WORK"' EXIT

git -C "$REPO" archive HEAD resume-editor sitemap.xml cv.pdf cv-classic.pdf | tar -x -C "$WORK" || exit 2
cd "$WORK" || exit 2
before=$(cat resume-editor/resume.html cv.pdf cv-classic.pdf sitemap.xml | cksum)
NO_WINDOW=1 PORT=$PORT node resume-editor/start.mjs > "$WORK/server.log" 2>&1 &
SERVER=$!
sleep 2
curl -s -N "$O/alive" > /dev/null &   # как открытое окно редактора: пока оно есть, программа работает
ALIVE=$!

# check "название" ожидаемый_код [что должно быть в ответе] -- аргументы curl
check() {
  name=$1; want=$2; shift 2
  text=''
  if [ "$1" != "--" ]; then text=$1; shift; fi
  shift
  code=$(curl -s -o "$BODY" -w '%{http_code}' "$@")
  if [ "$code" = "$want" ] && { [ -z "$text" ] || grep -q "$text" "$BODY"; }; then
    passed=$((passed + 1)); echo "ok    $name ($code)"
  else
    failed=$((failed + 1)); echo "FAIL  $name: код $code, ждали $want${text:+ и текст «$text»}: $(head -c 120 "$BODY" | tr '\n' ' ')"
  fi
}

V=$(curl -s -D - -o /dev/null "$O/resume.html" | tr -d '\r' | awk -F': ' 'tolower($1)=="version"{print $2}')
if [ -n "$V" ]; then passed=$((passed + 1)); echo "ok    resume.html приходит с версией файла"; else failed=$((failed + 1)); echo "FAIL  нет заголовка version у resume.html"; fi

check "страница редактора" 200 "<title>" -- "$O/"
check "текст резюме" 200 "<main>" -- "$O/resume.html"
check "скрипт редактора" 200 -- "$O/editor/editor.js"
check "PDF из папки сайта" 200 "%PDF" -- "$O/cv.pdf"
check "start.mjs наружу не отдаётся" 404 -- "$O/start.mjs"
check "выход из папки через .." 404 -- --path-as-is "$O/editor/../start.mjs"
check "выход из папки через %2e%2e" 404 -- --path-as-is "$O/editor/%2e%2e/start.mjs"
check "выход из папки к sitemap.xml" 404 -- --path-as-is "$O/editor/%2e%2e%2f%2e%2e%2fsitemap.xml"
check "чужой Host (подмена адреса)" 403 -- -H "Host: evil.example:$PORT" "$O/resume.html"
check "запись без Origin" 403 -- -X PUT -H "version: $V" --data-binary @resume-editor/resume.html "$O/resume.html"
check "запись со страницы из интернета" 403 -- -X PUT -H "Origin: https://evil.example" -H "version: $V" --data-binary @resume-editor/resume.html "$O/resume.html"
check "запись поверх чужой правки (старая версия)" 500 "изменился" -- -X PUT -H "Origin: $O" -H "version: 1" --data-binary @resume-editor/resume.html "$O/resume.html"
check "запись пустого текста" 500 "пустой текст" -- -X PUT -H "Origin: $O" -H "version: $V" --data-binary "x" "$O/resume.html"
check "обычное сохранение из редактора" 200 -- -X PUT -H "Origin: $O" -H "version: $V" --data-binary @resume-editor/resume.html "$O/resume.html"
check "PDF по запросу со страницы из интернета" 403 -- -X POST -H "Origin: https://evil.example" "$O/pdf"
if [ "${WITH_PDF:-}" = 1 ]; then
  check "кнопка «Сделать PDF» (нужен Chrome)" 200 "pages" -- -X POST -H "Origin: $O" --max-time 200 "$O/pdf"
else
  after=$(cat resume-editor/resume.html cv.pdf cv-classic.pdf sitemap.xml | cksum)
  if [ "$before" = "$after" ]; then passed=$((passed + 1)); echo "ok    отклонённые запросы ничего не изменили в файлах"; else failed=$((failed + 1)); echo "FAIL  файлы изменились"; fi
fi

kill $ALIVE 2>/dev/null
n=0; while kill -0 $SERVER 2>/dev/null && [ $n -lt 12 ]; do sleep 1; n=$((n + 1)); done
if kill -0 $SERVER 2>/dev/null; then failed=$((failed + 1)); echo "FAIL  программа не завершилась сама за 12 секунд после закрытия окна"; else passed=$((passed + 1)); echo "ok    после закрытия окна программа завершилась сама (~$n с)"; fi

echo
echo "Прошло: $passed, не прошло: $failed"
[ "$failed" = 0 ]
