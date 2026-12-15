/**
 * Resume viewer — a tiny UI on top of Mozilla pdf.js.
 *
 * Used in two places:
 *   - index.html: inside the <dialog> opened by the "Resume" contact tile;
 *   - cv.html:    as a full-page viewer at https://shapoval.pro/cv
 *
 * pdf.js (vendor/pdfjs, legacy build v4.10.38 for wide browser support) is
 * loaded lazily, only when the viewer is created. If it fails to load for any
 * reason, the viewer falls back to the browser's built-in PDF viewer (<iframe>)
 * plus a direct download link, so the resume is always reachable.
 *
 * Features: loading bar, crisp HiDPI rendering (re-rendered when the window
 * moves to a display with another pixel ratio, with a cap on canvas memory),
 * selectable text layer (so the browser's own Ctrl/⌘+F search works),
 * clickable PDF links, zoom (buttons, Ctrl/⌘ + wheel, trackpad and touch pinch,
 * keys + − 0), fit-to-width, page navigation, print (button and Ctrl/⌘+P),
 * fullscreen, download.
 */

const PDFJS_URL = new URL('./vendor/pdfjs/pdf.min.mjs', import.meta.url).href;
const WORKER_URL = new URL('./vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;

/** A Mac (or an iPad with a pointer): there a Control-click is a right click. */
const MAC = /^(Mac|iP)/.test(navigator.platform);

const MIN_ZOOM = 0.5;
const MAX_ZOOM = 4;
const ZOOM_STEP = 1.2;
/** Fit-width never upscales the page beyond this, so it stays readable on wide screens. */
const MAX_FIT_WIDTH = 920;
const PAGE_GUTTER = 32;
/** Fit-width may go below MIN_ZOOM: a 320 px phone needs about 47 %. */
const MIN_FIT_ZOOM = 0.25;
/**
 * Max pixels of one page canvas: 4096 × 4096, WebKit's per-canvas limit on iOS. Beyond it a page is
 * drawn at a lower resolution and stretched (on a Retina screen only above ~290 % zoom).
 */
const MAX_CANVAS_PIXELS = 4096 * 4096;
/** Print resolution: 2.5 × 72 dpi ≈ 180 dpi. */
const PRINT_SCALE = 2.5;

/* Font Awesome Free 5.13 glyphs (CC BY 4.0) — same icon family as the rest of the site. */
const SPRITE = `<svg class="sprite" width="0" height="0" aria-hidden="true" focusable="false"><defs><symbol id="cv-i-resume" viewBox="0 0 384 512"><path transform="matrix(1 0 0 -1 0 448)" d="M224 312c0-13.2 10.8-24 24-24h136v-328c0-13.3-10.7-24-24-24h-336c-13.3 0-24 10.7-24 24v464c0 13.3 10.7 24 24 24h200v-136zM288 76v8c0 6.6-5.4 12-12 12h-168c-6.6 0-12-5.4-12-12v-8c0-6.6 5.4-12 12-12h168c6.6 0 12 5.4 12 12zM288 140v8c0 6.6-5.4 12-12 12h-168c-6.6 0-12-5.4-12-12v-8c0-6.6 5.4-12 12-12h168c6.6 0 12 5.4 12 12zM288 212c0 6.6-5.4 12-12 12h-168c-6.6 0-12-5.4-12-12v-8c0-6.6 5.4-12 12-12h168c6.6 0 12 5.4 12 12v8zM384 326.1v-6.1h-128v128h6.1c6.4 0 12.5-2.5 17-7l97.9-98c4.5-4.5 7-10.6 7-16.9z"/></symbol><symbol id="cv-i-zoom-out" viewBox="0 0 512 512"><path transform="matrix(1 0 0 -1 0 448)" d="M304 256v-32c0-6.6-5.4-12-12-12h-168c-6.6 0-12 5.4-12 12v32c0 6.6 5.4 12 12 12h168c6.6 0 12-5.4 12-12zM505-28.7l-28.3-28.3c-9.4-9.4-24.6-9.4-33.9 0l-99.8 99.7c-4.5 4.5-7 10.6-7 17v16.3c-35.3-27.6-79.7-44-128-44c-114.9 0-208 93.1-208 208s93.1 208 208 208s208-93.1 208-208c0-48.3-16.4-92.7-44-128h16.3c6.4 0 12.5-2.5 17-7l99.7-99.7c9.3-9.4 9.3-24.6 0-34zM344 240c0 75.2-60.8 136-136 136s-136-60.8-136-136s60.8-136 136-136s136 60.8 136 136z"/></symbol><symbol id="cv-i-zoom-in" viewBox="0 0 512 512"><path transform="matrix(1 0 0 -1 0 448)" d="M304 256v-32c0-6.6-5.4-12-12-12h-56v-56c0-6.6-5.4-12-12-12h-32c-6.6 0-12 5.4-12 12v56h-56c-6.6 0-12 5.4-12 12v32c0 6.6 5.4 12 12 12h56v56c0 6.6 5.4 12 12 12h32c6.6 0 12-5.4 12-12v-56h56c6.6 0 12-5.4 12-12zM505-28.7l-28.3-28.3c-9.4-9.4-24.6-9.4-33.9 0l-99.8 99.7c-4.5 4.5-7 10.6-7 17v16.3c-35.3-27.6-79.7-44-128-44c-114.9 0-208 93.1-208 208s93.1 208 208 208s208-93.1 208-208c0-48.3-16.4-92.7-44-128h16.3c6.4 0 12.5-2.5 17-7l99.7-99.7c9.3-9.4 9.3-24.6 0-34zM344 240c0 75.2-60.8 136-136 136s-136-60.8-136-136s60.8-136 136-136s136 60.8 136 136z"/></symbol><symbol id="cv-i-prev" viewBox="0 0 448 512"><path transform="matrix(1 0 0 -1 0 448)" d="M241 317.5l194.3-194.3c9.4-9.4 9.4-24.6 0-33.9l-22.7-22.7c-9.4-9.4-24.5-9.4-33.9 0l-154.7 154l-154.7-154c-9.4-9.3-24.5-9.3-33.9 0l-22.7 22.7c-9.4 9.4-9.4 24.6 0 33.9l194.3 194.3c9.4 9.4 24.6 9.4 33.9 0z"/></symbol><symbol id="cv-i-next" viewBox="0 0 448 512"><path transform="matrix(1 0 0 -1 0 448)" d="M207 66.5l-194.3 194.3c-9.4 9.4-9.4 24.6 0 33.9l22.7 22.7c9.4 9.4 24.5 9.4 33.9 0l154.7-154l154.7 154c9.4 9.3 24.5 9.3 33.9 0l22.7-22.7c9.4-9.4 9.4-24.6 0-33.9l-194.3-194.3c-9.4-9.4-24.6-9.4-33.9 0z"/></symbol><symbol id="cv-i-print" viewBox="0 0 512 512"><path transform="matrix(1 0 0 -1 0 448)" d="M448 256c35.3 0 64-28.7 64-64v-112c0-8.8-7.2-16-16-16h-48v-96c0-17.7-14.3-32-32-32h-320c-17.7 0-32 14.3-32 32v96h-48c-8.8 0-16 7.2-16 16v112c0 35.3 28.7 64 64 64v160c0 17.7 14.3 32 32 32h274.7c8.5 0 16.6-3.4 22.6-9.4l45.3-45.2c6-6 9.4-14.1 9.4-22.6v-114.8zM384 0v96h-256v-96h256zM384 224v96h-48c-8.8 0-16 7.2-16 16v48h-192v-160h256zM432 152c13.2 0 24 10.8 24 24c0 13.3-10.8 24-24 24s-24-10.7-24-24c0-13.2 10.8-24 24-24z"/></symbol><symbol id="cv-i-fullscreen" viewBox="0 0 448 512"><path transform="matrix(1 0 0 -1 0 448)" d="M0 268v124c0 13.3 10.7 24 24 24h124c6.6 0 12-5.4 12-12v-40c0-6.6-5.4-12-12-12h-84v-84c0-6.6-5.4-12-12-12h-40c-6.6 0-12 5.4-12 12zM288 404c0 6.6 5.4 12 12 12h124c13.3 0 24-10.7 24-24v-124c0-6.6-5.4-12-12-12h-40c-6.6 0-12 5.4-12 12v84h-84c-6.6 0-12 5.4-12 12v40zM436 128c6.6 0 12-5.4 12-12v-124c0-13.3-10.7-24-24-24h-124c-6.6 0-12 5.4-12 12v40c0 6.6 5.4 12 12 12h84v84c0 6.6 5.4 12 12 12h40zM160-20c0-6.6-5.4-12-12-12h-124c-13.3 0-24 10.7-24 24v124c0 6.6 5.4 12 12 12h40c6.6 0 12-5.4 12-12v-84h84c6.6 0 12-5.4 12-12v-40z"/></symbol><symbol id="cv-i-fullscreen-exit" viewBox="0 0 448 512"><path transform="matrix(1 0 0 -1 0 448)" d="M436 256h-124c-13.3 0-24 10.7-24 24v124c0 6.6 5.4 12 12 12h40c6.6 0 12-5.4 12-12v-84h84c6.6 0 12-5.4 12-12v-40c0-6.6-5.4-12-12-12zM160 280c0-13.3-10.7-24-24-24h-124c-6.6 0-12 5.4-12 12v40c0 6.6 5.4 12 12 12h84v84c0 6.6 5.4 12 12 12h40c6.6 0 12-5.4 12-12v-124zM160-20c0-6.6-5.4-12-12-12h-40c-6.6 0-12 5.4-12 12v84h-84c-6.6 0-12 5.4-12 12v40c0 6.6 5.4 12 12 12h124c13.3 0 24-10.7 24-24v-124zM352-20c0-6.6-5.4-12-12-12h-40c-6.6 0-12 5.4-12 12v124c0 13.3 10.7 24 24 24h124c6.6 0 12-5.4 12-12v-40c0-6.6-5.4-12-12-12h-84v-84z"/></symbol><symbol id="cv-i-external" viewBox="0 0 512 512"><path transform="matrix(1 0 0 -1 0 448)" d="M432 128c8.8 0 16-7.2 16-16v-128c0-26.5-21.5-48-48-48h-352c-26.5 0-48 21.5-48 48v352c0 26.5 21.5 48 48 48h160c8.8 0 16-7.2 16-16v-32c0-8.8-7.2-16-16-16h-144v-320h320v112c0 8.8 7.2 16 16 16h32zM488 448c13.2 0 24-10.8 24-24v-128c0-21.5-26-32-41-17l-35.7 35.7l-243.6-243.7c-3.9-3.9-11.5-7.1-17-7.1s-13.1 3.2-17 7.1l-22.7 22.6c-3.9 3.9-7.1 11.5-7.1 17s3.2 13.1 7.1 17l243.7 243.6l-35.7 35.7c-15 15.1-4.4 41 17 41h128z"/></symbol><symbol id="cv-i-download" viewBox="0 0 512 512"><path transform="matrix(1 0 0 -1 0 448)" d="M216 448h80c13.3 0 24-10.7 24-24v-168h87.7c17.8 0 26.7-21.5 14.1-34.1l-152.1-152.2c-7.5-7.5-19.8-7.5-27.3 0l-152.3 152.2c-12.6 12.6-3.7 34.1 14.1 34.1h87.8v168c0 13.3 10.7 24 24 24zM512 72v-112c0-13.3-10.7-24-24-24h-464c-13.3 0-24 10.7-24 24v112c0 13.3 10.7 24 24 24h146.7l49-49c20.1-20.1 52.5-20.1 72.6 0l49 49h146.7c13.3 0 24-10.7 24-24zM388-16c0 11-9 20-20 20s-20-9-20-20s9-20 20-20s20 9 20 20zM452-16c0 11-9 20-20 20s-20-9-20-20s9-20 20-20s20 9 20 20z"/></symbol><symbol id="cv-i-close" viewBox="0 0 352 512"><path transform="matrix(1 0 0 -1 0 448)" d="M242.7 192l100.1-100.1c12.3-12.3 12.3-32.2 0-44.5l-22.2-22.2c-12.3-12.3-32.2-12.3-44.5 0l-100.1 100.1l-100.1-100.1c-12.3-12.3-32.2-12.3-44.5 0l-22.2 22.2c-12.3 12.3-12.3 32.2 0 44.5l100.1 100.1l-100.1 100.1c-12.3 12.3-12.3 32.2 0 44.5l22.2 22.2c12.3 12.3 32.2 12.3 44.5 0l100.1-100.1l100.1 100.1c12.3 12.3 32.2 12.3 44.5 0l22.2-22.2c12.3-12.3 12.3-32.2 0-44.5z"/></symbol></defs></svg>`;

const icon = (id) => `<svg class="icon" aria-hidden="true"><use href="#cv-i-${id}"></use></svg>`;

function injectSprite() {
  if (document.getElementById('cv-i-resume')) return;
  document.body.insertAdjacentHTML('afterbegin', SPRITE);
}

/** Frees a canvas bitmap right away instead of whenever the garbage collector gets to it. */
function releaseCanvas(canvas) {
  if (canvas) {
    canvas.width = 0;
    canvas.height = 0;
  }
}

/** Short accessible name for a link overlay: "Email …", "Call …", "Viber …" or host + path. */
function linkLabel(href) {
  try {
    const u = new URL(href);
    const rest = decodeURIComponent(href.slice(u.protocol.length)).replace(/^\/\//, '');
    if (u.protocol === 'mailto:') return `Email ${rest}`;
    if (u.protocol === 'tel:') return `Call ${rest}`;
    if (u.protocol === 'viber:') return `Viber ${(/number=([^&]+)/.exec(rest) || [null, rest])[1]}`;
    if (u.protocol === 'http:' || u.protocol === 'https:') return `${u.host}${u.pathname}`.replace(/^www\./, '').replace(/\/$/, '');
    return `${u.protocol.slice(0, -1)} ${rest}`;
  } catch {
    return href;
  }
}

/** The same link written differently (http/https, www., a trailing slash, %20s) gets the same key. */
function linkKey(href) {
  let s = href;
  try { s = decodeURIComponent(href); } catch { /* keep as is */ }
  return s.replace(/\s+/g, '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '').toLowerCase();
}

/**
 * Mount a viewer into `root`.
 * @param {HTMLElement} root
 * @param {{ url: string, fileName?: string, onClose?: () => void, openPageHref?: string }} options
 */
export function createViewer(root, { url, fileName = 'cv.pdf', onClose, openPageHref } = {}) {
  injectSprite();
  const canFullscreen = Boolean(document.fullscreenEnabled && root.requestFullscreen);

  root.classList.add('cv');
  root.innerHTML = `
    <div class="cv__toolbar" role="group" aria-label="Resume viewer controls">
      <div class="cv__group">
        <span class="cv__title">${icon('resume')}<span>Resume</span></span>
        <button class="cv__btn cv__btn--page" type="button" data-action="prev" aria-label="Previous page" title="Previous page">${icon('prev')}</button>
        <span class="cv__pages" aria-live="polite" aria-atomic="true"><span class="visually-hidden">Page </span><span data-page>–</span><span aria-hidden="true"> / </span><span class="visually-hidden"> of </span><span data-total>–</span></span>
        <button class="cv__btn cv__btn--page" type="button" data-action="next" aria-label="Next page" title="Next page">${icon('next')}</button>
      </div>
      <div class="cv__group" data-zoom-group>
        <button class="cv__btn" type="button" data-action="zoom-out" aria-label="Zoom out" title="Zoom out (−)">${icon('zoom-out')}</button>
        <button class="cv__btn cv__zoom" type="button" data-action="fit" aria-label="100%, fit to width" title="Fit to width (0)"><span data-zoom>100%</span></button>
        <button class="cv__btn" type="button" data-action="zoom-in" aria-label="Zoom in" title="Zoom in (+)">${icon('zoom-in')}</button>
      </div>
      <div class="cv__group">
        <button class="cv__btn cv__btn--wide" type="button" data-action="print" aria-label="Print" title="Print">${icon('print')}</button>
        ${canFullscreen ? `<button class="cv__btn cv__btn--wide" type="button" data-action="fullscreen" aria-label="Fullscreen" title="Fullscreen">${icon('fullscreen')}</button>` : ''}
        ${openPageHref ? `<a class="cv__btn cv__btn--page" href="${openPageHref}" target="_blank" rel="noopener" aria-label="Open in a new tab" title="Open in a new tab">${icon('external')}</a>` : ''}
        <a class="cv__btn cv__btn--accent" href="${url}" download="${fileName}" aria-label="Download PDF" title="Download PDF">${icon('download')}<span class="cv__btn-label">Download</span></a>
        ${onClose ? `<button class="cv__btn" type="button" data-action="close" aria-label="Close" title="Close (Esc)">${icon('close')}<span class="cv__btn-label">Close</span></button>` : ''}
      </div>
      <span class="cv__progress" aria-hidden="true"></span>
    </div>
    <div class="cv__stage" tabindex="0" role="region" aria-label="Resume pages">
      <div class="cv__status" data-status><span class="spinner" aria-hidden="true"></span><span>Loading resume…</span></div>
      <div class="cv__pages-wrap" data-pages></div>
    </div>`;

  const $ = (sel) => root.querySelector(sel);
  const stage = $('.cv__stage');
  const pagesWrap = $('[data-pages]');
  const statusEl = $('[data-status]');
  const zoomLabel = $('[data-zoom]');
  const fitBtn = $('[data-action="fit"]');
  const pageLabel = $('[data-page]');
  const totalLabel = $('[data-total]');
  const prevBtn = $('[data-action="prev"]');
  const nextBtn = $('[data-action="next"]');
  const fullscreenBtn = $('[data-action="fullscreen"]');

  /**
   * Per page: `shown` is the resolution of the canvas on screen, `key` the one last asked for (on screen
   * or being drawn), `pending` that render; `rendered` turns true after the first one.
   * @type {{ pdfjs: any, loadingTask: any, doc: any, pages: Array<{ page: any, base: any, el: HTMLElement, canvas: HTMLCanvasElement, text: HTMLElement, textLayer: any, task: any, key: string|null, shown: string|null, pending: Promise<void>|null, rendered: boolean }>, zoom: number, fit: boolean, current: number, renderTimer: number, destroyed: boolean, themed: boolean }}
   */
  const state = { pdfjs: null, loadingTask: null, doc: null, pages: [], zoom: 1, fit: true, current: 1, renderTimer: 0, destroyed: false, themed: false };
  /** Removes the listeners on `root`, window and document in destroy(); the inner elements go with `root.innerHTML`. */
  const listeners = new AbortController();
  const { signal } = listeners;

  // The stage's focus ring is for keyboard users only (CSS: .cv__stage[data-kbd]:focus). :focus-visible alone
  // is not enough: Safari marks the script focus that follows showModal() as visible (WebKit bug 247416),
  // and every browser does so for a focus on page load, so mouse users saw a frame around the pages.
  const MODIFIER_KEY = /^(Shift|Control|Alt|AltGraph|Meta|OS|CapsLock|Fn|FnLock|Hyper|Super)$/;
  // Moving around counts with any modifier held: Safari reaches links with Option+Tab by default, and
  // Option/⌘ + arrows and Ctrl + Home/End scroll. Other shortcuts (Ctrl/⌘ + F, + wheel zoom) do not.
  const NAV_KEY = /^(Tab|Arrow(Up|Down|Left|Right)|Page(Up|Down)|Home|End)$/;
  document.addEventListener('keydown', (e) => {
    if (NAV_KEY.test(e.key) || (!e.ctrlKey && !e.metaKey && !e.altKey && !MODIFIER_KEY.test(e.key))) stage.dataset.kbd = '';
  }, { capture: true, signal });
  document.addEventListener('pointerdown', () => { delete stage.dataset.kbd; }, { capture: true, signal });

  // ---------- Toolbar ----------
  root.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-action]');
    if (!btn || btn.getAttribute('aria-disabled') === 'true') return;
    const action = btn.dataset.action;
    if (action === 'zoom-in') setZoom(state.zoom * ZOOM_STEP);
    else if (action === 'zoom-out') setZoom(state.zoom / ZOOM_STEP);
    else if (action === 'fit') fitWidth();
    else if (action === 'prev') goToPage(state.current - 1);
    else if (action === 'next') goToPage(state.current + 1);
    else if (action === 'print') print();
    else if (action === 'fullscreen') toggleFullscreen();
    else if (action === 'close') onClose?.();
  }, { signal });

  // Mouse and touch presses on the toolbar don't take the focus: it stays on the pages, so the keys keep
  // scrolling them. Keyboard and screen-reader activations leave the focus on the button they used.
  // Close does take it: that press tells the browser the mouse is in use, so the focus it hands back to the
  // Resume link on closing shows no ring (and no tooltip) after the pages were scrolled with a key.
  $('.cv__toolbar').addEventListener('mousedown', (e) => {
    if (e.target.closest('a')) return;
    // A right or middle press (or a Control-click, the right click of a Mac) activates nothing: it leaves the
    // focus on the pages. On Close, Space and Enter would close the viewer instead of scrolling it.
    if (e.button !== 0 || (e.ctrlKey && MAC)) {
      e.preventDefault();
      return;
    }
    const closeBtn = e.target.closest('[data-action="close"]');
    if (closeBtn) {
      // A press slid off Close is no click: give the focus back to the pages, or Space and Enter would close
      // the viewer instead of scrolling it. (<body>: where a browser that doesn't focus clicked buttons leaves it.)
      onRelease((ev) => {
        if (ev.type === 'mouseup' && closeBtn.contains(ev.target)) return; // a click: the viewer closes
        const active = document.activeElement;
        if (active === closeBtn || active === document.body) stage.focus({ preventScroll: true });
      });
      return;
    }
    e.preventDefault();
    // Firefox makes a button :active only as the default action of mousedown: show the press by class too.
    const btn = e.target.closest('.cv__btn');
    if (btn) {
      btn.classList.add('is-pressed');
      onRelease(() => btn.classList.remove('is-pressed'));
    }
  }, { signal });

  /**
   * Calls `done` once the left mouse button is let go. A release over the fallback's <iframe>, or in another
   * tab or window, never reaches this document: then the next mouse move here without the button held counts
   * instead, or the window losing the focus (back in it, a key can come before any mouse move).
   */
  function onRelease(done) {
    const end = (e) => {
      if (e.type === 'mousemove' && e.buttons & 1) return;
      removeEventListener('mouseup', end);
      removeEventListener('mousemove', end);
      removeEventListener('blur', end);
      done(e);
    };
    addEventListener('mouseup', end);
    addEventListener('mousemove', end);
    addEventListener('blur', end);
  }

  // Keyboard: + / − / 0 while focus is inside the viewer. The scrolling keys work natively on the focused
  // stage; on a toolbar button they would do nothing, so from there they scroll the pages too.
  const SCROLL_KEYS = new Map([['PageDown', 0.9], ['PageUp', -0.9], ['ArrowDown', 40], ['ArrowUp', -40], ['Home', -Infinity], ['End', Infinity]]);
  root.addEventListener('keydown', (e) => {
    if (e.target.closest('input, textarea, select') || e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom(state.zoom * ZOOM_STEP); }
    else if (e.key === '-' || e.key === '_') { e.preventDefault(); setZoom(state.zoom / ZOOM_STEP); }
    else if (e.key === '0') { e.preventDefault(); fitWidth(); }
    else if (SCROLL_KEYS.has(e.key) && !e.shiftKey && !stage.contains(e.target)) {
      e.preventDefault();
      const step = SCROLL_KEYS.get(e.key);
      if (!Number.isFinite(step)) stage.scrollTop = step < 0 ? 0 : stage.scrollHeight;
      else stage.scrollTop += Math.abs(step) < 1 ? step * stage.clientHeight : step;
    }
  }, { signal });

  // Ctrl/⌘ + wheel, and trackpad pinch (Chrome, Edge, Firefox and Safari 15+ send it as ctrl + wheel with
  // deltaY ≈ −100·ln(scale), so exp() follows the fingers). One mouse-wheel notch is capped
  // at one zoom-button step; uncapped it multiplied the zoom by e ≈ 2.7.
  stage.addEventListener('wheel', (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const unit = e.deltaMode === 1 ? 40 : e.deltaMode === 2 ? 800 : 1; // lines / pages -> px
    const factor = Math.exp(-e.deltaY * unit * 0.01);
    setZoom(state.zoom * Math.min(ZOOM_STEP, Math.max(1 / ZOOM_STEP, factor)), { x: e.clientX, y: e.clientY });
  }, { passive: false });

  // Two-finger pinch on touch screens.
  let pinch = null;
  const touchDist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  stage.addEventListener('touchstart', (e) => {
    // zoom null: begun while loading. The first move once load() has fitted the pages takes its base from there,
    // not from the zoom before the fit (it jumped from 58 % to about 100 % mid-gesture).
    if (e.touches.length === 2) pinch = { dist: touchDist(e.touches), zoom: laidOut() ? state.zoom : null };
  }, { passive: true });
  stage.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length !== 2) return;
    e.preventDefault();
    if (pinch.zoom === null) {
      if (!laidOut()) return;
      pinch = { dist: touchDist(e.touches), zoom: state.zoom };
    }
    const cx = (e.touches[0].clientX + e.touches[1].clientX) / 2;
    const cy = (e.touches[0].clientY + e.touches[1].clientY) / 2;
    setZoom(pinch.zoom * (touchDist(e.touches) / pinch.dist), { x: cx, y: cy });
  }, { passive: false });
  const endPinch = (e) => { if (e.touches.length < 2) pinch = null; };
  stage.addEventListener('touchend', endPinch, { passive: true });
  stage.addEventListener('touchcancel', endPinch, { passive: true });

  // Keep "fit to width" in sync with the stage width. As in pdf.js, the line at the top of the view stays
  // there: a phone turned to landscape keeps its place (it moved by up to half a page), and the start of the
  // resume stays the start. The end stays the end too, also when only the height changed (fullscreen, a
  // shorter window). A hidden stage (closed dialog, width 0) must not be "fitted": that re-rendered every
  // page at 50 % in the background and showed blurry pages on the next open.
  let lastWidth = 0;
  let atEnd = false; // the view shows the end of the pages: kept up to date by updateCurrentPage()
  const resizeObserver = new ResizeObserver(() => {
    const width = stage.clientWidth;
    if (!width) return;
    const end = atEnd; // from before the resize: the observer only runs once the stage has its new size
    if (width !== lastWidth) {
      lastWidth = width;
      if (state.fit) fitWidth(viewTop(end));
    }
    if (end) stage.scrollTop = stage.scrollHeight;
    // A taller or shorter stage can start or stop scrolling, and move the 40 % line, without a scroll event.
    updateCurrentPage();
  });
  resizeObserver.observe(stage);

  /** The top-left corner of the view, as a zoom anchor; with `end`, the end of the pages stays in view instead. */
  function viewTop(end = false) {
    const rect = stage.getBoundingClientRect();
    return { x: rect.left, y: rect.top, end };
  }

  // The window moved between a Retina and a 1× display (or the browser zoom changed): re-render the
  // pages at the new resolution, so they are neither blurry nor needlessly large.
  function watchDpr() {
    if (state.destroyed) return;
    matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`).addEventListener?.('change', () => {
      watchDpr();
      scheduleRender();
    }, { once: true, signal });
  }
  watchDpr();

  // Current page = the last page whose top has passed 40% of the visible area.
  let scrollFrame = 0;
  stage.addEventListener('scroll', () => {
    cancelAnimationFrame(scrollFrame);
    scrollFrame = requestAnimationFrame(updateCurrentPage);
  }, { passive: true });

  /** load() creates the pages one by one, then puts them in the layout together, sized: until then, nothing to count or zoom. */
  function laidOut() {
    return state.pages[0]?.el.isConnected === true;
  }

  function updateCurrentPage() {
    if (!laidOut()) return;
    // Zoomed out so far that every page is in view: page 1, and nothing to page through.
    const scrollable = stage.scrollHeight > stage.clientHeight + 1;
    atEnd = scrollable && stage.scrollTop > 1 && stage.scrollTop + stage.clientHeight >= stage.scrollHeight - 1;
    let current = 1;
    if (scrollable) {
      const line = stage.scrollTop + stage.clientHeight * 0.4;
      for (const p of state.pages) if (p.el.offsetTop <= line) current = Number(p.el.dataset.pageNumber);
      // At either end, the first or the last page: zoomed out, the last page's top may never reach the
      // line, and page 2's top may be past it already at the top.
      if (stage.scrollTop <= 1) current = 1;
      else if (atEnd) current = state.pages.length;
    }
    setDisabled(prevBtn, !scrollable || current <= 1);
    setDisabled(nextBtn, !scrollable || current >= state.pages.length);
    // Unchanged: no write, so the live region doesn't get a new text node on every scroll frame.
    if (current === state.current && pageLabel.textContent === String(current)) return;
    state.current = current;
    pageLabel.textContent = String(current);
  }

  /**
   * aria-disabled rather than `disabled`: a disabled button drops keyboard focus to <body> on the first or
   * last page. This one keeps focus, is announced as unavailable, and the toolbar handler ignores it.
   */
  function setDisabled(btn, disabled) {
    if (btn && btn.getAttribute('aria-disabled') !== String(disabled)) btn.setAttribute('aria-disabled', String(disabled));
  }

  function goToPage(n) {
    const p = state.pages[n - 1];
    if (!p) return;
    let top = p.el.offsetTop - 16;
    // Back from the end of a zoomed-out document: the view can already be above page n's top (the end came
    // first), so scrolling there would not move it. Go to the nearest page start above the view instead.
    if (n < state.current && top >= stage.scrollTop - 1) {
      const above = state.pages.filter((q) => q.el.offsetTop - 16 < stage.scrollTop - 1).pop();
      top = above ? above.el.offsetTop - 16 : 0;
    }
    stage.scrollTo({ top, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  }

  // ---------- Zoom ----------
  function fitScale() {
    const first = state.pages[0];
    if (!first) return 1;
    const width = stage.clientWidth || lastWidth; // hidden: fit to the width it last had on screen
    if (!width) return state.zoom;
    const available = Math.min(width - PAGE_GUTTER, MAX_FIT_WIDTH);
    return Math.max(MIN_FIT_ZOOM, available / first.base.width);
  }

  /** @param {{ x: number, y: number, end?: boolean }} [anchor] see applyZoom */
  function fitWidth(anchor) {
    state.fit = true;
    applyZoom(fitScale(), anchor);
  }

  function setZoom(next, anchor) {
    if (!laidOut()) return; // still loading: load() fits the pages to the width once they are laid out
    state.fit = false;
    const min = Math.min(MIN_ZOOM, fitScale()); // on a 320 px phone "fit" is below MIN_ZOOM
    applyZoom(Math.min(MAX_ZOOM, Math.max(min, next)), anchor);
  }

  /**
   * Resize page boxes immediately (cheap, CSS only — the canvas just stretches),
   * then re-render canvases at the new resolution after a short pause.
   * @param {{ x: number, y: number, end?: boolean }} [anchor] the point that stays in place, in client coordinates;
   *   default: the centre. With `end` (a refit at the end), vertically the end of the pages stays in view instead.
   */
  function applyZoom(zoom, anchor) {
    if (!laidOut() || zoom === state.zoom) return;
    const rect = stage.getBoundingClientRect();
    const ax = anchor ? anchor.x - rect.left : stage.clientWidth / 2;
    const ay = anchor ? anchor.y - rect.top : stage.clientHeight / 2;
    // Remember which point of which page is under the cursor (or the centre). Padding, gaps and
    // centring do not scale with the zoom, so the whole scroll area cannot simply be scaled: a point in the
    // padding or in a gap keeps its distance in px from the page next to it (the top of the view, at the start).
    const px = stage.scrollLeft + ax;
    const py = stage.scrollTop + ay;
    const ref = state.pages.find((p) => p.el.offsetTop + p.el.offsetHeight >= py) || state.pages[state.pages.length - 1];
    const visible = ref.el.offsetWidth > 0;
    const top = ref.el.offsetTop;
    const bottom = top + ref.el.offsetHeight;
    const off = py < top ? py - top : py > bottom ? py - bottom : 0; // above the page (< 0) or below the last one
    const rx = visible ? (px - ref.el.offsetLeft) / ref.el.offsetWidth : 0;
    const ry = visible ? (Math.min(Math.max(py, top), bottom) - top) / ref.el.offsetHeight : 0;

    state.zoom = zoom;
    // Renders for the zoom just left are of no use any more (draw() then lets renderAll() start over),
    // unless they draw the very bitmap this zoom needs too: above the size cap, every zoom does.
    for (const p of state.pages) {
      if (p.rendered && p.task && p.key !== bitmap(p.page.getViewport({ scale: zoom })).key) p.task.cancel();
    }
    for (const p of state.pages) sizePage(p);
    showZoom();

    if (visible) {
      stage.scrollLeft = ref.el.offsetLeft + rx * ref.el.offsetWidth - ax;
      // A refit at the end goes there before the pages are counted below, so the counter doesn't flash the
      // page at the top of the view first.
      stage.scrollTop = anchor?.end ? stage.scrollHeight : ref.el.offsetTop + ry * ref.el.offsetHeight + off - ay;
    }
    // A zoom that leaves the view where it was (all pages in view) fires no scroll event.
    updateCurrentPage();
    scheduleRender();
  }

  /** The zoom level is the Fit button's visible text, so its accessible name starts with it too. */
  function showZoom() {
    const pct = `${Math.round(state.zoom * 100)}%`;
    zoomLabel.textContent = pct;
    fitBtn.setAttribute('aria-label', `${pct}, fit to width`);
  }

  function sizePage(p) {
    p.el.style.width = `${Math.floor(p.base.width * state.zoom)}px`;
    p.el.style.height = `${Math.floor(p.base.height * state.zoom)}px`;
    p.el.style.setProperty('--scale-factor', String(state.zoom));
  }

  function scheduleRender(delay = 160) {
    if (state.destroyed) return;
    clearTimeout(state.renderTimer);
    state.renderTimer = setTimeout(() => renderAll().catch((err) => console.warn('[cv] render failed:', err)), delay);
  }

  // ---------- Rendering ----------
  function renderAll() {
    return Promise.all(state.pages.map(renderPage));
  }

  /**
   * The bitmap a page gets at a viewport: device pixels, but capped, so above the cap the page is drawn at a
   * lower resolution and stretched instead of going blank (iOS) or taking hundreds of MB of graphics memory
   * per page (it was up to 70 Mpx). The key is rounded: a zoom that only differs by float noise, or a larger
   * zoom above the cap, gives the same bitmap and needs no new render.
   */
  function bitmap(viewport) {
    const ratio = Math.min(window.devicePixelRatio || 1, 3, Math.sqrt(MAX_CANVAS_PIXELS / (viewport.width * viewport.height)));
    return { ratio, key: `${(viewport.width * ratio).toFixed(1)}x${(viewport.height * ratio).toFixed(1)}` };
  }

  /** Render a page at the current zoom and device pixel ratio, unless it already is (or is being) rendered so. */
  function renderPage(p) {
    if (state.destroyed) return Promise.resolve();
    const viewport = p.page.getViewport({ scale: state.zoom });
    const { ratio, key } = bitmap(viewport);
    if (key === p.key) return p.pending; // already on screen, or being drawn, at this resolution
    p.task?.cancel(); // drawn for another zoom: no longer needed
    p.key = key;
    // Zoomed back before the new render finished: the canvas on screen is right again.
    p.pending = key === p.shown ? Promise.resolve() : draw(p, viewport, ratio, key);
    return p.pending;
  }

  async function draw(p, viewport, ratio, key) {
    // Render into an off-screen canvas, then swap — avoids a blank flash while re-rendering.
    const canvas = document.createElement('canvas');
    canvas.className = 'cv__canvas';
    canvas.width = Math.floor(viewport.width * ratio);
    canvas.height = Math.floor(viewport.height * ratio);
    const task = p.page.render({
      canvasContext: canvas.getContext('2d', { alpha: false }),
      viewport,
      transform: ratio !== 1 ? [ratio, 0, 0, ratio, 0, 0] : null,
    });
    // pdf.js draws in chunks inside animation frames; with three pages that made frames so long that
    // key presses (PageDown, arrows) were dropped. A task in between lets them through.
    task.onContinue = (cont) => setTimeout(cont, 0);
    p.task = task;
    try {
      await task.promise;
    } catch (err) {
      releaseCanvas(canvas);
      if (p.key === key) p.key = null; // a real error: allow a retry
      if (err?.name === 'RenderingCancelledException') return;
      throw err;
    } finally {
      if (p.task === task) p.task = null;
    }
    if (state.destroyed || p.key !== key) {
      releaseCanvas(canvas);
      return;
    }
    if (!state.themed && p === state.pages[0]) adoptDocumentColors(canvas);
    // After a GPU reset (sleep/wake, graphics switching) the browser restores the canvas empty: draw it again
    // (one debounced render for all pages that lost theirs).
    canvas.addEventListener('contextrestored', () => {
      if (p.canvas !== canvas) return;
      p.key = p.shown = null;
      scheduleRender();
    });
    const old = p.canvas;
    old.replaceWith(canvas);
    releaseCanvas(old);
    p.canvas = canvas;
    p.shown = key;
    if (!p.rendered) {
      p.rendered = true;
      p.el.classList.add('is-rendered');
      if (p === state.pages[0]) statusEl.hidden = true; // the page in view, not whichever finished first
    }
    await renderText(p, viewport);
  }

  /**
   * Make the backdrop continue the resume: sample the page's left edge (top,
   * middle, bottom) and use those colours for the stage gradient. Light pages
   * (a future white resume) keep the default dark-blue backdrop. Runs once, on
   * the first render of page 1, before that canvas is shown; the CSS defaults
   * are the colours of the current PDF, so nothing visibly changes.
   */
  function adoptDocumentColors(canvas) {
    state.themed = true;
    try {
      const x = Math.floor(canvas.width * 0.015);
      const column = canvas.getContext('2d').getImageData(x, 0, 1, canvas.height).data; // one read-back
      const pick = (fy) => {
        const i = Math.min(canvas.height - 1, Math.floor(canvas.height * fy)) * 4;
        const [r, g, b] = [column[i], column[i + 1], column[i + 2]];
        return { r, g, b, lum: (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255 };
      };
      const top = pick(0.01), mid = pick(0.55), bottom = pick(0.985);
      if (Math.max(top.lum, mid.lum, bottom.lum) > 0.45) return;
      // Slightly darker than the page itself, so the document stays the brightest thing on screen.
      const css = (c, k = 0.82) => `rgb(${Math.round(c.r * k)} ${Math.round(c.g * k)} ${Math.round(c.b * k)})`;
      root.style.setProperty('--cv-top', css(top));
      root.style.setProperty('--cv-mid', css(mid));
      root.style.setProperty('--cv-bottom', css(bottom));
      root.style.setProperty('--cv-glow', `rgb(${bottom.r} ${bottom.g} ${bottom.b} / .5)`);
    } catch { /* keep the default backdrop */ }
  }

  /** Selectable text over the canvas; built once per page, then only re-laid out for a new zoom. */
  async function renderText(p, viewport) {
    const { TextLayer } = state.pdfjs;
    if (!TextLayer) return;
    if (p.textLayer) {
      p.textLayer.update({ viewport });
      return;
    }
    const layer = document.createElement('div');
    layer.className = 'textLayer';
    const textLayer = new TextLayer({
      textContentSource: p.page.streamTextContent(),
      container: layer,
      viewport,
    });
    p.textLayer = textLayer;
    try {
      await textLayer.render();
    } catch (err) {
      if (p.textLayer === textLayer) p.textLayer = null; // try again with the next render
      if (!state.destroyed) console.warn('[cv] text layer failed:', err);
      return;
    }
    if (state.destroyed) return;
    p.text.replaceWith(layer);
    p.text = layer;
  }

  /** Real <a> elements over PDF link annotations (scaled with the page via percentages). */
  async function renderLinks(p) {
    const annotations = await p.page.getAnnotations({ intent: 'display' });
    const links = [];
    for (const a of annotations) {
      if (a.subtype !== 'Link') continue;
      // pdf.js fills `url` only for http(s)/ftp/mailto/tel; messenger links (the Viber icon) are in `unsafeUrl`.
      const href = a.url || (/^(viber|skype|tg|whatsapp|sms):/i.test(a.unsafeUrl || '') ? a.unsafeUrl : '');
      if (!href) continue;
      const [x1, y1, x2, y2] = p.base.convertToViewportRectangle(a.rect);
      const x = Math.min(x1, x2), y = Math.min(y1, y2), w = Math.abs(x2 - x1), h = Math.abs(y2 - y1);
      links.push({ href, x, y, w, h, key: linkKey(href) });
    }
    if (!links.length || state.destroyed) return;
    // Reading order for Tab and screen readers: top to bottom, left to right within a line.
    const band = 0.005 * p.base.height;
    links.sort((a, b) => (Math.abs(a.y - b.y) > band ? a.y - b.y : a.x - b.x));
    // An icon and its text often link to the same place: only the larger one takes a Tab stop.
    const main = new Map();
    for (const l of links) if (!main.has(l.key) || l.w * l.h > main.get(l.key).w * main.get(l.key).h) main.set(l.key, l);
    const layer = document.createElement('div');
    layer.className = 'cv__links';
    for (const l of links) {
      const link = document.createElement('a');
      link.href = l.href;
      if (/^https?:/i.test(l.href)) { // tel:, mailto: and viber: open their app, not an empty tab
        link.target = '_blank';
        link.rel = 'noopener';
      }
      link.title = l.href;
      link.setAttribute('aria-label', linkLabel(l.href));
      if (main.get(l.key) !== l) {
        link.tabIndex = -1;
        link.setAttribute('aria-hidden', 'true');
      }
      link.style.left = `${(l.x / p.base.width) * 100}%`;
      link.style.top = `${(l.y / p.base.height) * 100}%`;
      link.style.width = `${(l.w / p.base.width) * 100}%`;
      link.style.height = `${(l.h / p.base.height) * 100}%`;
      layer.append(link);
    }
    p.el.append(layer);
  }

  // ---------- Print: high-resolution page images in a print-only container ----------
  let printing = false;
  async function print() {
    if (printing || !state.pages.length) return;
    printing = true;
    removePrintSheets(); // left over if a browser never fired afterprint
    const sheet = document.createElement('div');
    sheet.className = 'cv-print';
    try {
      for (const p of state.pages) {
        const viewport = p.page.getViewport({ scale: PRINT_SCALE });
        const canvas = document.createElement('canvas');
        canvas.width = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        await p.page.render({ canvasContext: canvas.getContext('2d', { alpha: false }), viewport, intent: 'print' }).promise;
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
        releaseCanvas(canvas);
        const img = new Image();
        img.alt = `Resume, page ${p.el.dataset.pageNumber}`;
        img.src = URL.createObjectURL(blob);
        await img.decode().catch(() => {});
        sheet.append(img);
      }
      document.body.append(sheet);
      document.documentElement.classList.add('cv-printing');
      addEventListener('afterprint', () => { removePrintSheets(); printing = false; }, { once: true });
      window.print();
    } catch (err) {
      console.warn('[cv] print failed, opening the PDF instead:', err);
      sheet.remove();
      document.documentElement.classList.remove('cv-printing');
      printing = false;
      window.open(url, '_blank', 'noopener');
    }
  }

  /** Removes the print-only copies (and frees their images) and the print isolation class. */
  function removePrintSheets() {
    document.querySelectorAll('.cv-print').forEach((sheet) => {
      sheet.querySelectorAll('img').forEach((img) => URL.revokeObjectURL(img.src));
      sheet.querySelectorAll('canvas').forEach(releaseCanvas);
      sheet.remove();
    });
    document.documentElement.classList.remove('cv-printing');
  }

  // Ctrl/⌘ + P or File › Print while the viewer is on screen: print the pages as they are rendered
  // (the Print button renders sharper images first, which cannot be done synchronously here).
  const onBeforePrint = () => {
    if (printing || state.destroyed || !stage.clientWidth || !state.pages.length || !state.pages.every((p) => p.rendered)) return;
    if (document.querySelector('.cv-print')) return;
    const sheet = document.createElement('div');
    sheet.className = 'cv-print';
    for (const p of state.pages) {
      const copy = document.createElement('canvas');
      copy.width = p.canvas.width;
      copy.height = p.canvas.height;
      copy.getContext('2d', { alpha: false }).drawImage(p.canvas, 0, 0);
      sheet.append(copy);
    }
    document.body.append(sheet);
    document.documentElement.classList.add('cv-printing');
    addEventListener('afterprint', removePrintSheets, { once: true });
  };
  addEventListener('beforeprint', onBeforePrint, { signal });

  // ---------- Fullscreen ----------
  function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else root.requestFullscreen().catch(() => {});
  }
  const onFullscreenChange = () => {
    if (!fullscreenBtn) return;
    const active = document.fullscreenElement === root;
    fullscreenBtn.innerHTML = icon(active ? 'fullscreen-exit' : 'fullscreen');
    fullscreenBtn.setAttribute('aria-label', active ? 'Exit fullscreen' : 'Fullscreen');
    fullscreenBtn.title = active ? 'Exit fullscreen' : 'Fullscreen';
  };
  document.addEventListener('fullscreenchange', onFullscreenChange, { signal });

  // ---------- Loading ----------
  async function load() {
    try {
      const pdfjs = await import(PDFJS_URL);
      if (state.destroyed) return;
      pdfjs.GlobalWorkerOptions.workerSrc = WORKER_URL;
      state.pdfjs = pdfjs;
      root.style.setProperty('--progress', '0.15');
      const task = pdfjs.getDocument({ url, isEvalSupported: false, verbosity: 0 });
      state.loadingTask = task; // destroy() ends it, and its worker, even before the PDF has arrived
      task.onProgress = ({ loaded, total }) => {
        if (total) root.style.setProperty('--progress', String(0.15 + 0.85 * Math.min(1, loaded / total)));
      };
      state.doc = await task.promise;
      root.style.setProperty('--progress', '1');
      if (state.destroyed) return;

      const total = state.doc.numPages;
      for (let n = 1; n <= total; n++) {
        const page = await state.doc.getPage(n);
        const el = document.createElement('div');
        el.className = 'cv__page';
        el.dataset.pageNumber = String(n);
        // A named group, not role=img: the text layer and the links inside stay readable by screen readers.
        el.setAttribute('role', 'group');
        el.setAttribute('aria-label', `Page ${n} of ${total}`);
        const canvas = document.createElement('canvas');
        canvas.className = 'cv__canvas';
        const text = document.createElement('div');
        el.append(canvas, text);
        const p = { page, base: page.getViewport({ scale: 1 }), el, canvas, text, textLayer: null, task: null, key: null, shown: null, pending: null, rendered: false };
        state.pages.push(p);
        renderLinks(p).catch(() => {});
      }
      // One render per page at the fitted size. Pages enter the layout only once sized: a 300×150 placeholder
      // could add a scrollbar halfway through, refit the zoom and scroll the view deep into page 1.
      state.zoom = fitScale();
      for (const p of state.pages) {
        sizePage(p);
        pagesWrap.append(p.el);
      }
      // The pages overflow now. Where the scrollbar takes space (and scrollbar-gutter is unsupported:
      // Safari < 18.2), the width just shrank: fit again before rendering, not after.
      const fitted = fitScale();
      if (fitted !== state.zoom) {
        state.zoom = fitted;
        for (const p of state.pages) sizePage(p);
      }
      lastWidth = stage.clientWidth || lastWidth;
      showZoom();
      // The page count together with the page number: one update of the live counter, "Page 1 of 3",
      // not "Page – of 3" first.
      totalLabel.textContent = total;
      updateCurrentPage();
      // The page in view first, alone; then the rest. The pages fade in as they are drawn, and the spinner
      // stays until page 1 is (they used to appear blank white for a second or two).
      await renderPage(state.pages[0]);
      await renderAll();
      statusEl.hidden = true;
      root.classList.add('is-ready');
    } catch (err) {
      if (state.destroyed) return;
      console.warn('[cv] pdf.js unavailable, using native viewer:', err);
      fallback(err);
    }
  }

  /** Native browser PDF viewer as a safety net. */
  function fallback(err) {
    if (state.destroyed) return;
    root.classList.add('is-fallback', 'is-ready');
    root.querySelectorAll('[data-zoom-group], .cv__btn--page[data-action], .cv__pages, [data-action="print"]').forEach((el) => { el.hidden = true; });
    if (/^(MissingPDFException|UnexpectedResponseException|ResponseException)$/.test(err?.name || '')) {
      root.querySelectorAll('.cv__btn[download], .cv__btn[target="_blank"]').forEach((el) => { el.hidden = true; });
      stage.innerHTML = '<p class="cv__fallback-note" role="alert">The resume is temporarily unavailable. Please try again a bit later.</p>';
      return;
    }
    // Above the native viewer, so it stays on screen (iOS 15 shows only the first page in an <iframe>).
    stage.innerHTML = `
      <p class="cv__fallback-note">Can't see the resume? <a href="${url}" target="_blank" rel="noopener">Open the PDF</a> or <a href="${url}" download="${fileName}">download it</a>.</p>
      <iframe class="cv__frame" src="${url}#view=FitH" title="Resume — Dmitrii Shapoval (PDF)"></iframe>`;
  }

  load();

  return {
    /** @param {{ keyboard?: boolean }} [options] keyboard: opened from the keyboard, so show the focus ring at once */
    focus({ keyboard = false } = {}) {
      if (keyboard) stage.dataset.kbd = '';
      stage.focus({ preventScroll: true });
    },
    refit: () => {
      // The window was resized while the dialog was closed (the observer skips a hidden stage).
      const end = atEnd;
      if (state.fit) fitWidth(viewTop(end));
      if (end) stage.scrollTop = stage.scrollHeight;
      updateCurrentPage(); // laid out while the dialog was closed: count again now that the pages are on screen
    },
    exitFullscreen: () => { if (document.fullscreenElement === root) document.exitFullscreen(); },
    destroy() {
      state.destroyed = true;
      clearTimeout(state.renderTimer);
      resizeObserver.disconnect();
      listeners.abort();
      for (const p of state.pages) {
        p.task?.cancel();
        p.textLayer?.cancel();
        releaseCanvas(p.canvas);
      }
      state.loadingTask?.destroy().catch(() => {}); // also destroys state.doc and ends the pdf.js worker
      root.innerHTML = '';
    },
  };
}
