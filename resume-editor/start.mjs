#!/usr/bin/env node
// Resume editor for Linux, Mac and Windows. Needs only Node 18+ and Google Chrome (or Edge), no packages.
// It lives in the repository of the site and puts the PDFs straight into their places there. Commit and push stay with you.
//   node start.mjs            opens the editor, the resume-* files do the same with a double click
//   node start.mjs pdf        makes cv.pdf and cv-classic.pdf from resume.html without opening it
//   node start.mjs shortcut   Linux: makes the icon, resume-linux.sh calls it by itself
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { existsSync, statSync } from 'node:fs';
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';

const run = promisify(execFile);

const HERE = path.dirname(fileURLToPath(import.meta.url)), SITE = path.dirname(HERE);
const file = (...p) => path.join(HERE, ...p);
const task = process.argv[2];
const ME = `${task ?? 'editor'} ${statSync(file('start.mjs')).mtimeMs} ${HERE}`; // this copy of the program in this version
let origin; // http://127.0.0.1:47321
const CHROME = ['/usr/bin/google-chrome', '/usr/bin/chromium', '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ...['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe'].flatMap((exe) => ['ProgramFiles', 'ProgramFiles(x86)', 'LOCALAPPDATA'].map((dir) => path.join(process.env[dir] ?? '', exe))),
].find(existsSync);
const PDFS = { pdf: 'cv.pdf', classic: 'cv-classic.pdf' }; // the new and the old look: the address of the page and the file made from it
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.ttf': 'font/ttf', '.pdf': 'application/pdf' };

const version = async () => String((await fs.stat(file('resume.html'))).mtimeMs);

/** Saves the text, but never over a change made by something else. */
async function save(html, known) {
  if (!html.includes('<main>') || !html.includes('<aside>')) throw new Error('пустой текст, файл не тронут');
  if (known !== await version()) throw new Error('resume.html изменился в другом окне или программе, обновите страницу (F5)');
  await fs.writeFile(file('resume.html.new'), html);
  await fs.rename(file('resume.html.new'), file('resume.html'));
}

/** Prints both looks into the site and sets today's date for them in the site map. Nothing is replaced until both PDFs are good. */
async function makePdfs() {
  if (!CHROME) throw new Error('не найден Google Chrome');
  const map = path.join(SITE, 'sitemap.xml');
  const xml = await fs.readFile(map, 'utf8').catch(() => { throw new Error(`папка редактора должна лежать внутри сайта, а в ${SITE} его нет`); });
  const temp = await fs.mkdtemp(path.join(os.tmpdir(), 'resume-'));
  try {
    const made = await Promise.allSettled(Object.entries(PDFS).map(async ([look, name]) => {
      const out = path.join(temp, name);
      await run(CHROME, ['--headless=new', `--user-data-dir=${path.join(temp, look)}`, '--no-first-run', '--disable-extensions', '--disable-component-update', // downloads nothing, leaves nothing
        '--no-pdf-header-footer', '--font-render-hinting=none', '--virtual-time-budget=10000', `--print-to-pdf=${out}`, `${origin}/?${look}`], { timeout: 90_000 });
      const pdf = await fs.readFile(out, 'latin1');
      if (!pdf.includes('/Title (Dmitrii Shapoval)')) throw new Error(`${name} не собрался, прежние PDF не тронуты. Проверьте последние правки в resume.html`);
      return pdf.match(/\/Type \/Page\b/g).length;
    }));
    const failed = made.find((m) => m.reason); if (failed) throw failed.reason;
    for (const name of Object.values(PDFS)) await fs.copyFile(path.join(temp, name), path.join(SITE, name));
    const today = new Date().toLocaleDateString('sv'); // 2026-12-22
    await fs.writeFile(map, xml.replace(/(\/cv(?:\.pdf)?<\/loc>\s*<lastmod>)[\d-]{10}/g, (_, start) => start + today));
    const head = await fs.readFile(path.join(SITE, '.git/HEAD'), 'utf8').catch(() => '');
    return { pages: made.map((m) => m.value), branch: head.trim().replace('ref: refs/heads/', '') };
  } finally { await fs.rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}

/** The icon in the list of programs, on the desktop and on resume-linux.sh itself: file managers open a plain script as text. */
async function makeShortcut() {
  if (process.platform !== 'linux') throw new Error('значок нужен только на Linux, на Mac и Windows дважды щёлкните по файлу запуска');
  const chrome = await fs.readFile(path.join(os.homedir(), '.config/google-chrome/Local State'), 'utf8').then(JSON.parse, () => ({}));
  const entry = `[Desktop Entry]
Type=Application
Name=Редактор резюме
Comment=Новая и старая версия резюме из одного текста
Exec=sh "${file('resume-linux.sh')}"
Icon=resume-editor
Terminal=false
Categories=Office;
StartupWMClass=chrome-127.0.0.1__-${(chrome.profile?.last_used ?? 'Default').replace(' ', '_')}
`; // the last line is the name Chrome gives the window: the dock shows it with this icon
  const doubleClick = `[Desktop Entry]
Type=Application
Name=Редактор резюме
Exec=sh %f
Icon=resume-editor
MimeType=application/x-resume-editor;
NoDisplay=true
`; // runs the file that was clicked, in whatever copy of the repository it lies
  const type = `<?xml version="1.0" encoding="UTF-8"?>
<mime-info xmlns="http://www.freedesktop.org/standards/shared-mime-info">
  <mime-type type="application/x-resume-editor">
    <comment>Редактор резюме</comment>
    <sub-class-of type="application/x-shellscript"/>
    <icon name="resume-editor"/>
    <glob pattern="resume-linux.sh"/>
  </mime-type>
</mime-info>
`;
  const share = path.join(os.homedir(), '.local/share'), desktop = (await run('xdg-user-dir', ['DESKTOP'])).stdout.trim();
  const put = async (where, text, mode) => { await fs.mkdir(path.dirname(where), { recursive: true }); await fs.writeFile(where, text, { mode }); };
  await put(path.join(share, 'icons/hicolor/scalable/apps/resume-editor.svg'), await fs.readFile(file('editor/img/icon.svg')));
  await fs.utimes(path.join(share, 'icons/hicolor'), new Date(), new Date()); // otherwise the desktop trusts its old list of icons
  await put(path.join(share, 'mime/packages/resume-editor.xml'), type);
  await put(path.join(share, 'applications/resume-editor.desktop'), entry);
  await put(path.join(share, 'applications/resume-editor-file.desktop'), doubleClick);
  await run('update-mime-database', [path.join(share, 'mime')]);
  await run('update-desktop-database', [path.join(share, 'applications')]);
  await put(path.join(desktop, 'resume-editor.desktop'), entry, 0o755);
  await run('gio', ['set', path.join(desktop, 'resume-editor.desktop'), 'metadata::trusted', 'true']).catch(() => {}); // otherwise Ubuntu asks before it starts an icon from the desktop
  console.log('Готово: значок на рабочем столе, в списке программ и на файле resume-linux.sh');
}

let busy = 0; // windows that are open or about to open, and PDFs in the making
/** The program ends a few seconds after the last of them. */
function leave() { busy--; setTimeout(() => { if (!busy && !task) process.exit(); }, 5000); }

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin).pathname;
    // Only this editor may write: a page from the internet has another origin or host.
    if (`http://${req.headers.host}` !== origin || (req.method !== 'GET' && req.headers.origin !== origin)) return res.writeHead(403).end();
    if (req.method === 'PUT' && url === '/resume.html') {
      const parts = []; for await (const part of req) parts.push(part);
      await save(Buffer.concat(parts).toString(), req.headers.version);
      return res.setHeader('version', await version()).end();
    }
    if (req.method === 'POST' && url === '/pdf') { busy++; const done = await makePdfs().finally(leave); return res.setHeader('content-type', 'application/json').end(JSON.stringify(done)); }
    if (url === '/me') { busy++; setTimeout(leave, 60_000).unref(); return res.end(ME); } // a second start asks before it opens its window here: wait for it
    if (url === '/alive') { busy++; res.writeHead(200, { 'content-type': 'text/event-stream' }).write('\n'); return req.on('close', leave); }
    const wanted = url === '/' ? 'editor/editor.html' : decodeURIComponent(url.slice(1));
    if (!/^(editor\/[\w./-]+|resume\.html|cv(-classic)?\.pdf)$/.test(wanted) || wanted.includes('..')) return res.writeHead(404).end();
    if (wanted === 'resume.html') res.setHeader('version', await version());
    const body = await fs.readFile(path.join(wanted.endsWith('.pdf') ? SITE : HERE, wanted));
    res.writeHead(200, { 'content-type': TYPES[path.extname(wanted)] ?? 'application/octet-stream', 'cache-control': 'no-store' }).end(body);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(e.code === 'ENOENT' ? 404 : 500, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(e.message);
  }
});

/** Takes the first free port: an editor from another copy of the repository may be open too. False if this same editor already works. */
async function listen() {
  const take = (port) => new Promise((done, failed) => {
    server.once('error', (e) => (['EADDRINUSE', 'EACCES'].includes(e.code) ? done(false) : failed(e))).listen(port, '127.0.0.1', () => done(true));
  });
  for (let port = Number(process.env.PORT ?? 47321); ; port++) {
    origin = `http://127.0.0.1:${port}`;
    if (await take(port)) return true;
    if (!task && await fetch(`${origin}/me`, { signal: AbortSignal.timeout(2000) }).then((r) => r.text()).catch(() => '') === ME) return false;
  }
}

function openWindow() {
  if (process.env.NO_WINDOW) return;
  const [program, ...args] = CHROME ? [CHROME, `--app=${origin}`] : [{ darwin: 'open', win32: 'explorer' }[process.platform] ?? 'xdg-open', origin];
  spawn(program, args, { detached: true, stdio: 'ignore' }).unref();
}

const TASKS = {
  async pdf() {
    await listen();
    const { pages } = await makePdfs();
    console.log(`Готово, оба PDF заменены в ${SITE}\nСтраниц: новая версия ${pages[0]}, старая ${pages[1]}`);
  },
  shortcut: makeShortcut,
};
if (!task) {
  console.log(await listen() ? `Редактор резюме: ${origin}\nЗакроете окно — программа завершится сама.` : 'Редактор уже запущен, открываю ещё одно его окно.');
  openWindow();
} else if (TASKS[task]) {
  await TASKS[task]().catch((e) => { console.error(`Не получилось: ${e.message}`); process.exitCode = 1; });
  server.close();
} else console.log('Команды: pdf, shortcut. Без команды откроется редактор.');
