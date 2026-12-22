// Resume editor. The text itself lives in resume.html; this file splits it into pages and makes it editable.
// /?pdf shows the same pages without the controls, /?classic shows them in the old look:
// Chrome prints these addresses into cv.pdf and cv-classic.pdf.
import { classic } from './classic.js';

const EDIT = !location.search, CLASSIC = location.search === '?classic';
const $ = (s, root = document) => root.querySelector(s);
const $$ = (s, root = document) => [...root.querySelectorAll(s)];
const [paper, text, tools, state, dialog, old] = ['#paper', '#text', '#tools', '#state', 'dialog', '#old'].map((s) => $(s));

// ---------- Pages ----------
const PT = 4 / 3, PAGE = 792 * PT, GAP = EDIT || window !== top ? 24 : 0, STEP = PAGE + GAP;
/** Where the text may stand on a page: the top of a section, the top under a repeated heading, the end of a column. */
const [TOP, UNDER_HEADING, END] = CLASSIC
  ? [20.7 * PT, { ASIDE: 43.9 * PT, MAIN: 25.9 * PT }, { ASIDE: 772 * PT, MAIN: 752 * PT }]
  : [33 * PT, { ASIDE: 61 * PT, MAIN: 63 * PT }, { ASIDE: 768 * PT, MAIN: 750 * PT }];
const PIECES = 'section, article, article > p:not(.meta), main li, .skill, .lang, section > p'; // never cut by a page end
/** What has to stay on one page with the piece: a heading or a company name is never left alone at the bottom. */
const tail = (el) => el.matches('section') ? tail($(PIECES, el) ?? $('h2', el)) : el.matches('article') ? $('p:not(.meta, :empty), li:not(:empty)', el) ?? el : el;

function flow() {
  paper.classList.remove('tight');
  const { pages, end } = layout();
  if (pages > 1 && end < PAGE * 0.4) { // a few lines on the last page: smaller gaps may save it
    paper.classList.add('tight');
    if (layout().pages === pages) { paper.classList.remove('tight'); layout(); }
  }
  if (EDIT) placeTools();
}
function layout() {
  const heads = []; let pages, end = 0;
  const y = (el, edge) => el.getBoundingClientRect()[edge] - paper.getBoundingClientRect().top;
  for (const column of $$('aside, main', text)) {
    const name = column.tagName, pieces = $$(PIECES, column);
    for (const el of pieces) el.style.marginTop = '';
    for (const el of pieces) {
      const top = y(el, 'top'), page = Math.floor(top / STEP), section = el.matches('section');
      // In the old look the sections stand in another order: a new page only if it leaves no big hole on this one
      const wanted = el.matches('.new-page') && el.previousElementSibling && top > page * STEP + (CLASSIC ? PAGE / 2 : UNDER_HEADING[name]);
      if (!wanted && y(tail(el), 'bottom') <= page * STEP + END[name]) continue;
      el.style.marginTop = `${parseFloat(getComputedStyle(el).marginTop) + (page + 1) * STEP + (section ? TOP : UNDER_HEADING[name]) - top}px`;
      if (!section && UNDER_HEADING[name] > TOP) heads.push([page + 1, `<h2 class="${name.toLowerCase()} ${el.closest('section').classList[0]}">${$('h2', el.closest('section')).innerHTML}</h2>`]);
    }
    if (pieces.length) end = Math.max(end, y(tail(pieces.at(-1)), 'bottom'));
  }
  pages = Math.floor(end / STEP) + 1;
  const each = (f) => Array.from({ length: pages }, (_, n) => f(n)).join('');
  const linkedin = $('.linkedin a', text)?.textContent.trim(), link = linkedin ? `<a href="${LINKS.linkedin(linkedin)}">${linkedin}</a>` : '';
  draw('#sheets', each((n) => `<div class="sheet" style="top:${n * STEP}px">${heads.filter((h) => h[0] === n).map((h) => h[1]).join('')}</div>`));
  draw('#feet', each((n) => `<p class="foot" style="top:${n * STEP + 760 * PT}px"><em>${$('.updated', text)?.innerHTML ?? ''}</em>Also, the actual version is on the site ${link}<span>${n + 1} / ${pages}</span></p>`));
  paper.style.height = `${pages * STEP - GAP}px`;
  return { pages, end: end - (pages - 1) * STEP };
}
const drawn = {};
function draw(where, html) { if (drawn[where] !== html) $(where).innerHTML = drawn[where] = html; }

// ---------- Fields ----------
const TYPED = 'li:not(.contacts *), p:not(.meta, .role, .updated, .skill p)'; // running text: Enter makes one more
const BOLD = `${TYPED}, .skill p`;
const HINTS = { h1: 'NAME', '.role': 'Role', '.contacts a:not(.viber)': '…', h2: 'Section', h3: 'Job title', 'article h4': 'Company', time: '01.01.2026 – present',
  '.meta': 'React Native · Full-time, remote', '.skill h4': 'Group', '.skill p': 'Skills', '.lang b': 'Language', '.lang span': 'Level', [TYPED]: 'Text' };
const FIELDS = Object.keys(HINTS).join();
// The address of a contact is made from its text
const LINKS = { phone: (t) => `tel:${t.replace(/[^+\d]/g, '')}`, mail: (t) => `mailto:${t}`, telegram: (t) => `https://t.me/${t.replace('@', '')}`, linkedin: (t) => `https://www.${t}`, site: (t) => `https://${t}` };
function link(root) {
  for (const li of $$('.contacts li', root)) {
    const [a, viber] = li.children;
    a.href = (LINKS[li.className] ?? LINKS.site)(a.textContent.trim());
    if (viber) viber.href = `viber://chat?number=${a.getAttribute('href').slice(4)}`;
  }
}

function show(html) {
  text.innerHTML = html;
  if (CLASSIC) { $$(FIELDS, text).forEach((el, n) => { el.dataset.n = n; }); classic(text); } // the numbers lead from a text of the old look to its field in the editor
  if (!EDIT) {
    link(text); // the file may have been edited by hand
    for (const el of $$('article, .skill, .lang', text)) if (!el.textContent.trim()) el.remove(); // added, but not filled in
  }
  prepare();
}
function prepare() {
  if (EDIT) {
    for (const [fields, hint] of Object.entries(HINTS)) for (const el of $$(fields, text)) { el.contentEditable = 'true'; el.dataset.hint = hint; }
    for (const a of $$('.contacts a', text)) a.removeAttribute('href'); // a click puts the caret there; content() makes the address again
  }
  flow();
}
/** The text as it goes into resume.html: without anything the editor, the browser or its extensions added. */
const TAGS = /^(header|aside|main|section|article|div|h[1-4]|p|ul|ol|li|time|span|a|b|br|img)$/;
function content() {
  const copy = text.cloneNode(true);
  link(copy);
  for (const el of $$('*', copy)) {
    el.classList.remove('unit');
    for (const { name, value } of [...el.attributes]) if (!value || !['class', 'href', 'src', 'alt'].includes(name)) el.removeAttribute(name);
    if (!TAGS.test(el.localName) || el.matches('span:not(.lang > span), b b, :is(h1, h2, h3, h4) b')) el.replaceWith(...el.childNodes);
  }
  return copy.innerHTML.replaceAll('&nbsp;', ' ');
}

// ---------- Changes: undo, saving ----------
const past = []; let now = 0, timer = 0, saving = Promise.resolve(true);
function changed() {
  clearTimeout(timer); timer = 0;
  if (content() === past[now]) return;
  $('.updated', text).textContent = `updated ${new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}`;
  past.splice(now + 1, Infinity, content()); now = past.length - 1;
  save();
}
function step(by) {
  if (timer) changed();
  if (past[now + by] === undefined) return;
  now += by;
  const n = $$('[contenteditable]', text).indexOf(document.activeElement);
  show(past[now]);
  $$('[contenteditable]', text)[n]?.focus({ preventScroll: true });
  save();
}
function save() {
  const html = past[now], say = (t) => { state.textContent = t; };
  say('Сохраняю…');
  saving = saving.then(() => send('PUT', '/resume.html', html)).then(() => { say(`${pagesText()} · сохранено`); if (look === 'classic') see(look); return true; }, (e) => { say(`Не сохранено: ${e.message}`); return false; });
}
function pagesText(page = document) { const n = $$('.sheet', page).length; return `${n} ${n === 1 ? 'страница' : n < 5 ? 'страницы' : 'страниц'}`; }
let version = ''; // of resume.html: the program refuses to overwrite a file that something else has changed
async function send(method, url, body) {
  const r = await fetch(url, { method, body, headers: { version }, keepalive: true }).catch(() => { throw new Error('программа остановлена. Не закрывая окно, запустите её снова и поправьте любую букву'); });
  if (!r.ok) throw new Error(await r.text());
  version = r.headers.get('version') ?? version;
  return r.headers.get('content-type') === 'application/json' ? r.json() : null;
}

// ---------- Tools beside the current piece ----------
const KINDS = [['.skill', 'Навыки', 'Группа'], ['.lang', 'Язык', 'Язык'], ['li:not(.contacts *)', 'Пункт', 'Пункт'], ['article > p:not(.meta)', 'Описание', 'Пункт'], ['section > p', 'Абзац', 'Абзац'],
  ['.education article', 'Место учёбы', 'Место учёбы'], ['article', 'Место работы', 'Место работы'], ['section', 'Раздел', '']];
let unit = null;
function select(field) {
  unit?.classList.remove('unit');
  const kind = KINDS.find(([s]) => field?.closest(s));
  unit = kind ? field.closest(kind[0]) : null;
  tools.hidden = !unit;
  if (!unit) return;
  unit.classList.add('unit');
  const button = (name) => $(`[data-do=${name}]`, tools), block = unit.matches('article, section');
  $('b', tools).textContent = kind[1];
  button('add').textContent = unit.matches('article') ? '＋ Новое выше' : `＋ ${kind[2]} ниже`;
  button('add').hidden = !kind[2];
  button('bold').hidden = !field.matches(BOLD);
  button('page').hidden = !block;
  button('page').textContent = unit.matches('.new-page') ? 'Сразу следом' : 'С новой страницы';
  placeTools();
}
function placeTools() {
  if (!unit?.isConnected) return;
  const box = unit.getBoundingClientRect(), sheet = paper.getBoundingClientRect();
  tools.style.top = `${box.top + scrollY - 4}px`;
  tools.style.left = `${unit.closest('aside') ? Math.max(4, sheet.left - 158) : Math.min(innerWidth - 150, sheet.right + 16)}px`;
}

const JOB = '<article>\n      <h3></h3>\n      <h4></h4><time></time>\n      <p class="meta"></p>\n      <p></p>\n      <ul>\n        <li></li>\n      </ul>\n    </article>';
function add(near) {
  const box = document.createElement('template');
  box.innerHTML = near.matches('.experience, .experience article') ? JOB : near.matches('article > p') ? '<li></li>' : near.outerHTML;
  const el = box.content.firstElementChild;
  $('.qr', el)?.remove(); el.classList.remove('with-qr', 'new-page');
  for (const field of [el, ...$$('[contenteditable]', el)]) if (field.hasAttribute('contenteditable')) field.replaceChildren();
  if (near.matches('section')) near.append(el);
  else if (near.matches('article')) near.before(el, '\n    ');
  else if (near.matches('article > p')) $('ul', near.parentElement).prepend('\n        ', el);
  else near.after('\n    ', el);
  prepare();
  caret(el.hasAttribute('contenteditable') ? el : $('[contenteditable]', el));
  el.scrollIntoView({ block: 'nearest' });
}
function move(where) {
  const other = where === 'up' ? unit.previousElementSibling : unit.nextElementSibling;
  if (!other || other.matches('h2, .meta') || other.localName !== unit.localName) return;
  // The neighbour moves, so the caret stays where it is; the line break of the file stays between the two
  if (where === 'up') unit.after(unit.previousSibling, other); else unit.before(other, unit.nextSibling);
  flow(); unit.scrollIntoView({ block: 'nearest' });
}
/** Takes the element out together with its line in the file. */
function drop(el) { if (el.previousSibling?.nodeType === 3) el.previousSibling.remove(); el.remove(); }
function remove() {
  const near = unit.nextElementSibling ?? unit.previousElementSibling;
  drop(unit); prepare();
  if (near?.isConnected) caret(near.matches('[contenteditable]') ? near : $('[contenteditable]', near)); else select(null);
}
function caret(field, atEnd = false) {
  if (!field) return;
  field.focus({ preventScroll: true });
  getSelection().selectAllChildren(field); if (field.childNodes.length) getSelection()[atEnd ? 'collapseToEnd' : 'collapseToStart']();
}

// ---------- The two looks ----------
let look = 'fresh';
/** Shows the new or the old look: on the page and, when the PDFs are open, in the dialog. */
async function see(name) {
  look = name;
  if (look === 'classic' && !await saving) look = 'fresh'; // the message in the bar tells why
  for (const button of $$('.looks button')) button.setAttribute('aria-pressed', button.dataset.do === look);
  if (dialog.open) $('iframe', dialog).src = `/${look === 'classic' ? 'cv-classic' : 'cv'}.pdf?${Date.now()}#navpanes=0&view=FitH`;
  if (look === 'classic') old.src = '/?classic'; // showOld() goes on when its pages are ready
  else if (document.body.classList.contains('old')) { document.body.classList.remove('old'); old.style.height = ''; state.textContent = pagesText(); }
}
function showOld() {
  if (look !== 'classic') return;
  const page = old.contentDocument;
  document.activeElement.blur(); document.body.classList.add('old');
  old.style.height = $('#paper', page).style.height;
  state.textContent = `${pagesText(page)} · щёлкните по тексту, чтобы исправить`;
  page.addEventListener('keydown', keys);
  page.addEventListener('click', (e) => { // leads to the same field of the new look
    e.preventDefault();
    const field = $$('[contenteditable]', text)[e.target.closest('[data-n]')?.dataset.n];
    if (field) { see('fresh'); caret(field); field.scrollIntoView({ block: 'center' }); }
  });
}

const ACTIONS = {
  fresh: () => see('fresh'), classic: () => see('classic'),
  undo: () => step(-1), redo: () => step(1),
  bold: () => document.execCommand('bold'),
  job: () => { see('fresh'); add($('.experience article', text) ?? $('.experience', text)); }, add: () => add(unit),
  up: () => move('up'), down: () => move('down'), remove,
  page: () => { unit.classList.toggle('new-page'); flow(); select(document.activeElement); },
  async pdf() {
    if (timer) changed();
    if (!await saving) return;
    state.textContent = 'Делаю оба PDF…';
    await send('POST', '/pdf').then(({ branch }) => {
      $('dialog p').textContent = 'Готово: оба PDF заменены в папке сайта. Осталось в GitKraken: Commit и Push.'
        + (['master', ''].includes(branch) ? '' : `\nСейчас открыта ветка ${branch}, а сайт показывает master.`);
      dialog.showModal(); state.textContent = pagesText(); see(look);
    }, (e) => { state.textContent = `PDF не получились: ${e.message}`; });
  },
};

// ---------- Typing ----------
/** Splits the text at the caret: the rest goes into a new paragraph or bullet. */
function split(field) {
  const range = getSelection().getRangeAt(0); range.deleteContents(); range.setEnd(field, field.childNodes.length);
  const rest = range.extractContents(), lead = field.matches('article > p'), first = lead && $('li', field.parentElement);
  if (first && !first.textContent && !rest.textContent) return caret(first); // an empty bullet is already waiting
  const el = document.createElement(lead ? 'li' : field.localName); el.append(rest);
  for (const piece of [field, el]) { piece.normalize(); for (const b of $$('b', piece)) if (!b.textContent) b.remove(); if (!piece.textContent.trim()) piece.replaceChildren(); }
  if (lead) $('ul', field.parentElement).prepend('\n        ', el); else field.after('\n        ', el);
  prepare(); caret(el);
}
/** Backspace at the very start: joins with the previous paragraph or bullet. */
function join(field) {
  let to = field.previousElementSibling;
  if (!to && !field.textContent.trim() && field.matches('article li')) to = $('p:not(.meta)', field.closest('article')); // an emptied first bullet
  if (!to?.matches(TYPED)) { // nothing to join with, but an emptied first paragraph or bullet goes away
    if (field.textContent.trim() || field.matches('article > p') || !field.nextElementSibling) return false;
    remove(); return true;
  }
  caret(to, true); const { anchorNode, anchorOffset } = getSelection();
  to.append(...field.childNodes); drop(field); prepare(); getSelection().collapse(anchorNode, anchorOffset);
  return true;
}
const atStart = (field) => { const r = getSelection().getRangeAt(0).cloneRange(); if (!r.collapsed) return false; r.setStart(field, 0); return !r.toString(); };

function keys(e) { // by the key's place, so that it works in the Russian layout too
  if (!e.ctrlKey && !e.metaKey) return;
  const does = { KeyZ: () => step(e.shiftKey ? 1 : -1), KeyY: () => step(1), KeyP: ACTIONS.pdf, KeyS: () => { if (timer) changed(); } }[e.code];
  if (does) { e.preventDefault(); does(); }
}

async function start() {
  if (EDIT) new EventSource('/alive'); // while this window is open, the program works
  if (CLASSIC) await new Promise((done) => { const css = $('link[href$="resume.css"]'); css.onload = done; css.href = 'editor/classic.css'; });
  const [html] = await Promise.all([fetch('/resume.html').then((r) => { version = r.headers.get('version'); return r.text(); }), ...[...document.fonts].map((f) => f.load())]);
  show(html);
  if (!EDIT) { document.title = 'Dmitrii Shapoval'; frameElement?.dispatchEvent(new Event('ready')); return; } // the title of the PDF is also the sign that the pages are ready

  document.body.classList.add('edit'); $('#bar').hidden = false;
  flow(); past.push(content()); state.textContent = pagesText();

  text.addEventListener('focusin', (e) => select(e.target));
  text.addEventListener('focusout', (e) => { if (document.hasFocus() && !e.relatedTarget) select(null); });
  text.addEventListener('input', (e) => {
    if (!e.target.textContent.trim()) e.target.replaceChildren();
    flow(); clearTimeout(timer); timer = setTimeout(changed, 500);
  });
  text.addEventListener('keydown', (e) => {
    const field = e.target;
    if (e.key === 'Enter') {
      e.preventDefault();
      if (e.shiftKey) document.execCommand('insertLineBreak');
      else if (field.matches(TYPED)) { split(field); changed(); }
      else { const all = $$('[contenteditable]', text); caret(all[all.indexOf(field) + 1]); }
    } else if (e.key === 'Backspace' && field.matches(TYPED) && atStart(field) && join(field)) { e.preventDefault(); changed(); }
  });
  text.addEventListener('beforeinput', (e) => { if (e.inputType.startsWith('format') && !(e.inputType === 'formatBold' && e.target.matches(BOLD))) e.preventDefault(); });
  text.addEventListener('paste', (e) => { // plain text only; several lines become several bullets
    e.preventDefault();
    const lines = e.clipboardData.getData('text/plain').split(/[\r\n]+/).map((l) => l.replace(/\s+/g, ' ').replace(/^\s*[•*–-]\s+/, '')).filter((l) => l.trim());
    if (!document.activeElement.matches(TYPED)) document.execCommand('insertText', false, lines.join(' '));
    else lines.forEach((line, n) => { if (n) split(document.activeElement); document.execCommand('insertText', false, line); });
  });
  for (const type of ['drop', 'dragstart']) text.addEventListener(type, (e) => e.preventDefault());
  paper.addEventListener('click', (e) => { if (e.target.closest('a')) e.preventDefault(); }); // links work in the PDF, not here

  document.addEventListener('mousedown', (e) => { if (e.target.closest('#bar, #tools')) e.preventDefault(); }); // the caret stays in the text
  document.addEventListener('click', (e) => {
    const name = e.target.closest('[data-do]')?.dataset.do;
    if (!name) return;
    if (timer) changed();
    ACTIONS[name]();
    if (!['undo', 'redo', 'pdf'].includes(name)) changed();
  });
  document.addEventListener('keydown', keys);
  old.addEventListener('ready', showOld);
  addEventListener('resize', placeTools);
  addEventListener('pagehide', () => { if (timer) changed(); }); // the window is being closed
}
start().catch((e) => { $('#bar').hidden = false; state.textContent = `resume.html не открылся, проверьте последнюю правку в нём: ${e.message}`; });
