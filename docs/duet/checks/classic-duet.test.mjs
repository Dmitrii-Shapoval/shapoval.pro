// Сделано Claude Duet (облачное ревью 25.12.2026). Код сайта этот файл не меняет.
// Запускает собственный resume-editor/editor/classic.js на настоящем resume.html (в jsdom, без браузера)
// и проверяет то, что README редактора обещает про старую версию резюме.
// Нужен пакет jsdom, и ставить его лучше вне репозитория:
//   mkdir -p /tmp/duet-checks && cp docs/duet/checks/classic-duet.test.mjs /tmp/duet-checks/
//   cd /tmp/duet-checks && npm install jsdom && node classic-duet.test.mjs /путь/к/shapoval.pro
import { JSDOM } from 'jsdom';
import fs from 'node:fs';
import { pathToFileURL } from 'node:url';

const R = process.argv[2];
if (!R) { console.error('Укажите путь к репозиторию: node classic-duet.test.mjs /путь/к/shapoval.pro'); process.exit(2); }
const { classic } = await import(pathToFileURL(`${R}/resume-editor/editor/classic.js`).href);
const html = fs.readFileSync(`${R}/resume-editor/resume.html`, 'utf8');
const make = () => new JSDOM(`<div id="text">${html}</div>`).window.document.querySelector('#text');
const before = make(), after = make();
// editor.js нумерует поля перед вызовом classic(); classic.js читает номер у строки .meta
[...after.querySelectorAll('*')].forEach((el, n) => { el.dataset.n = n; });

let passed = 0, failed = 0;
const check = (name, ok, extra = '') => { ok ? passed++ : failed++; console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${extra ? ' — ' + extra : ''}`); };
let error = null; try { classic(after); } catch (e) { error = e; }
check('classic() отрабатывает на resume.html без ошибки', !error, error?.message);
const jobs = (root) => [...root.querySelectorAll('.experience article h4')].map((h) => h.firstChild.textContent.trim());
check('места работы идут от старых к новым', JSON.stringify(jobs(after)) === JSON.stringify(jobs(before).reverse()), jobs(after).join(' → '));
check('ни одно место работы не потеряно', after.querySelectorAll('.experience article').length === before.querySelectorAll('.experience article').length);
check('Objective стоит последним в тёмной колонке', after.querySelector('aside').lastElementChild?.matches('.objective'));
check('Summary стоит в светлой колонке перед Additional information', after.querySelector('main > .summary')?.nextElementSibling?.matches('.additional'));
check('строка "updated" ведёт на свежую версию на сайте', !!after.querySelector('.updated a[href="https://shapoval.pro/cv"]'));
check('даты работы перенесены в строку со стеком', [...after.querySelectorAll('article')].every((a) => !a.querySelector(':scope > time')));
check('у каждой работы даты остались видны', [...after.querySelectorAll('.experience article')].every((a) => /\d{2}\.\d{2}\.\d{4}/.test(a.querySelector('.meta').textContent)));
check('пустые пункты убраны', [...after.querySelectorAll('li')].every((li) => li.textContent.trim()));
check('длинные названия библиотек не разрываются', [...after.querySelectorAll('.skill span[style*="nowrap"]')].map((s) => s.textContent).join(',').includes('react-native-webview'));
// <br> разделяет слова, поэтому считается пробелом
const words = (root) => { const c = root.cloneNode(true); c.querySelectorAll('br').forEach((br) => br.replaceWith(' ')); return c.textContent.replace(/\s+/g, ' ').match(/[A-Za-z]{4,}/g).sort().join(' '); };
const lost = words(before).split(' ').filter((w) => !words(after).includes(w));
check('ни одно слово текста не пропадает в старой версии', lost.length === 0, lost.slice(0, 8).join(', '));
console.log(`\nПрошло: ${passed}, не прошло: ${failed}`);
process.exitCode = failed ? 1 : 0;
