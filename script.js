/**
 * shapoval.pro — main page script (ES module).
 *  - welcome intro (skippable), theme toggle;
 *  - portrait: 3D tilt + glare on hover, click to enlarge (lightbox with a shared-element zoom);
 *  - email: click copies the address (the 2020 "Click to copy" tooltip), falls back to mailto:;
 *  - share button (Web Share API or "copy link");
 *  - resume: the built-in PDF viewer in a <dialog> (viewer.js is loaded on demand);
 *  - current year in the footer.
 */

// A namespace import: a common.js still in the HTTP cache from before a deploy (GitHub Pages keeps it for
// 10 minutes) may lack a newer export, and a missing named import would stop this whole module.
import * as common from './common.js';

const { initTheme, toast } = common;
// Without the export, probe as common.js does: Safari < 15.4 throws on ':focus-visible'.
const FOCUS_VISIBLE = common.FOCUS_VISIBLE ?? (() => {
    try {
        document.querySelector(':focus-visible');
        return ':focus-visible';
    } catch {
        return ':focus';
    }
})();

const root = document.documentElement;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');

initTheme();

// ---------- Welcome intro ----------
const intro = document.querySelector('[data-intro-screen]');
if (intro && root.dataset.intro === 'play') {
    const skip = () => { if (root.dataset.intro === 'play') root.dataset.intro = 'skip'; };
    intro.addEventListener('click', skip);
    addEventListener('keydown', skip, { once: true });
    addEventListener('wheel', skip, { once: true, passive: true });
    intro.addEventListener('animationend', (e) => {
        if (e.animationName === 'intro-out' && !e.pseudoElement) intro.remove();
    });
} else {
    intro?.remove();
}

// ---------- Contact tooltips: Esc hides the one under the pointer or the keyboard focus (WCAG 1.4.13) ----------
const tiles = document.querySelectorAll('.contacts .tile');
addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    tiles.forEach((tile) => { if (tile.matches(`:hover, ${FOCUS_VISIBLE}`)) tile.classList.add('tip-off'); });
});
tiles.forEach((tile) => {
    const reset = () => tile.classList.remove('tip-off');
    // The next hover shows the tip again, unless the keyboard focus still holds the dismissed tip open.
    tile.addEventListener('pointerleave', () => {
        if (tile.classList.contains('tip-off') && !tile.matches(FOCUS_VISIBLE)) reset();
    });
    tile.addEventListener('blur', reset);
    tile.addEventListener('focus', reset); // a new focus shows its tip, even where a hover tip was dismissed
});

// ---------- Email: copy to clipboard ----------
document.querySelectorAll('[data-copy-email]').forEach((link) => {
    const hint = link.querySelector('[data-copy-hint]');
    const hintDefault = hint?.innerHTML;
    let timer = 0;

    link.addEventListener('click', async (e) => {
        if (!navigator.clipboard?.writeText) return; // let mailto: work
        e.preventDefault();
        const email = link.dataset.copyEmail;
        try {
            await navigator.clipboard.writeText(email);
        } catch {
            location.href = link.href;
            return;
        }
        link.classList.add('is-copied');
        if (hint) hint.innerHTML = '<svg class="icon" aria-hidden="true"><use href="#i-check"></use></svg>Copied!';
        toast(`${email} copied`, { label: 'Write', href: link.href });
        clearTimeout(timer);
        timer = setTimeout(() => {
            link.classList.remove('is-copied');
            if (hint) hint.innerHTML = hintDefault;
        }, 2400);
    });
});

// ---------- Share ----------
const shareBtn = document.querySelector('[data-share]');
if (shareBtn && (navigator.share || navigator.clipboard?.writeText)) {
    shareBtn.hidden = false;
    shareBtn.addEventListener('click', async () => {
        const url = document.querySelector('link[rel="canonical"]')?.href || location.href;
        if (navigator.share) {
            try { await navigator.share({ title: document.title, text: 'Dmitrii Shapoval — Frontend Developer', url }); } catch { /* cancelled */ }
            return;
        }
        try {
            await navigator.clipboard.writeText(url);
            toast('Link copied');
        } catch { /* clipboard blocked */ }
    });
}

// ---------- Portrait: tilt + glare ----------
const portrait = document.querySelector('[data-portrait]');
const thumb = portrait?.querySelector('img');
let tiltFrame = 0;

function resetTilt() {
    cancelAnimationFrame(tiltFrame);
    portrait.classList.remove('is-tilting');
    for (const prop of ['--rx', '--ry', '--gx', '--gy']) portrait.style.removeProperty(prop);
}

if (portrait && matchMedia('(hover: hover) and (pointer: fine)').matches && !reducedMotion.matches) {
    let rect = null;
    portrait.addEventListener('pointerenter', () => {
        rect = portrait.getBoundingClientRect();
        portrait.classList.add('is-tilting');
    });
    portrait.addEventListener('pointermove', (e) => {
        if (!rect) return;
        const px = (e.clientX - rect.left) / rect.width - 0.5;
        const py = (e.clientY - rect.top) / rect.height - 0.5;
        cancelAnimationFrame(tiltFrame);
        tiltFrame = requestAnimationFrame(() => {
            const { style } = portrait;
            style.setProperty('--ry', `${(px * 12).toFixed(2)}deg`);
            style.setProperty('--rx', `${(-py * 10).toFixed(2)}deg`);
            style.setProperty('--gx', `${(px * rect.width).toFixed(1)}px`);
            style.setProperty('--gy', `${(py * rect.height).toFixed(1)}px`);
        });
    });
    portrait.addEventListener('pointerleave', () => { rect = null; resetTilt(); });
}

/*
 * A modal hides the page's scrollbar (html:has(dialog[open]) in style.css). A classic one gave the page its
 * width: the page reflowed wider and shorter under the modal, and near its end lost the scroll position.
 * keepScroll() measures the scrollbar before a modal opens (style.css keeps its width as padding meanwhile),
 * and restoreScroll() puts back a position the browser cut short, right after the last modal has closed.
 */
let savedScroll = null;
let savedWidth = 0;
function keepScroll() {
    if (savedScroll !== null) return; // another modal is open already
    savedScroll = scrollY;
    savedWidth = innerWidth;
    root.style.setProperty('--scrollbar-gap', `${Math.max(0, innerWidth - root.clientWidth)}px`);
}
function restoreScroll() {
    if (savedScroll === null || document.querySelector('dialog[open]')) return;
    // Not after a resize or a rotation (the old position means another place now), and only down to it: the
    // browser cut it short, never longer. (On a reload with the resume open, keepScroll() ran before the
    // browser brought back the page's old position, so it saved 0.)
    if (innerWidth === savedWidth && scrollY < savedScroll) scrollTo(0, savedScroll);
    savedScroll = null;
}

/**
 * A click on the backdrop of `dlg` calls `close`, but only when both the press and the release were on it, as
 * in the browsers' own light dismiss. A drag between the backdrop and the content (selecting the resume's
 * text, or a press on a button cancelled by moving away) sends its click to the dialog as well, the common
 * ancestor, and closed it. So did the second click of a double-click that opened it.
 */
function onBackdropClick(dlg, close) {
    let pressedOnBackdrop = false;
    let releasedOnBackdrop = false;
    dlg.addEventListener('pointerdown', (e) => { pressedOnBackdrop = e.target === dlg; });
    dlg.addEventListener('pointerup', (e) => { releasedOnBackdrop = e.target === dlg; });
    dlg.addEventListener('click', (e) => {
        if (e.target === dlg && pressedOnBackdrop && releasedOnBackdrop && e.detail < 2) close();
    });
}

// ---------- Portrait: lightbox (the 2020 "zoom-in" photo, now animated) ----------
const lightbox = document.getElementById('lightbox');
const FULL_PHOTO = 'images/avatar-832.webp';
let bigPhoto = null;
let openAnim = null; // the zoom from the portrait of the latest open
let closeAnim = null; // the zoom-out back into the portrait, while it runs

/** Transform that maps the box `to` onto the box `from` (both DOMRects), origin top-left. */
const flip = (from, to) =>
    `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width}, ${from.height / to.height})`;

function preloadFullPhoto() {
    const img = new Image();
    img.src = FULL_PHOTO;
}

function openLightbox() {
    if (!bigPhoto) {
        bigPhoto = new Image(832, 1181);
        bigPhoto.className = 'lightbox__img';
        bigPhoto.alt = thumb.alt;
        bigPhoto.decoding = 'async';
        bigPhoto.src = thumb.currentSrc || thumb.src; // already decoded: shows instantly
        const full = new Image();
        full.onload = () => { bigPhoto.src = FULL_PHOTO; };
        full.src = FULL_PHOTO;
        // Not the second click of a double-click on the portrait: it lands on the photo that is zooming in.
        bigPhoto.addEventListener('click', (e) => { if (e.detail < 2) closeLightbox(); });
        lightbox.querySelector('[data-lightbox-frame]').append(bigPhoto);
    }
    resetTilt();
    // Opened again while the zoom-out still runs (a second Esc closes the dialog at once): drop it, or it
    // would close the new lightbox when it ends.
    closeAnim?.cancel();
    closeAnim = null;
    // The zoom of an earlier open, if still running: its end is not this one's, and its transform must not be
    // measured into this one's target box.
    openAnim?.cancel();
    lightbox.classList.remove('is-closing');
    const from = thumb.getBoundingClientRect();
    keepScroll();
    lightbox.showModal();
    portrait.classList.add('is-lifted');
    const to = bigPhoto.getBoundingClientRect();
    const anim = openAnim = bigPhoto.animate([{ transform: flip(from, to) }, { transform: 'none' }], {
        duration: reducedMotion.matches ? 0 : 560,
        easing: 'cubic-bezier(.16, 1, .3, 1)',
    });
    // Not after an Esc during the zoom: the close button would then show from the first frame of the next open.
    anim.finished.then(() => {
        if (openAnim === anim && lightbox.open && !lightbox.classList.contains('is-closing')) lightbox.classList.add('is-ready');
    }, () => { /* cancelled: opened again */ });
}

function closeLightbox() {
    if (!lightbox.open || lightbox.classList.contains('is-closing')) return;
    lightbox.classList.remove('is-ready');
    lightbox.classList.add('is-closing');
    // Closed during the zoom-in (Esc, a click on the photo): zoom out from where the photo is now, not from
    // full size, and measure the full-size box without the zoom-in, so the zoom-out ends on the portrait.
    const current = getComputedStyle(bigPhoto).transform;
    openAnim?.cancel();
    const from = bigPhoto.getBoundingClientRect();
    const to = thumb.getBoundingClientRect();
    const anim = closeAnim = bigPhoto.animate([{ transform: current }, { transform: flip(to, from) }], {
        duration: reducedMotion.matches ? 0 : 420,
        easing: 'cubic-bezier(.65, 0, .35, 1)',
        fill: 'forwards',
    });
    anim.finished.then(() => {
        closeAnim = null;
        portrait.classList.remove('is-lifted');
        lightbox.close();
        restoreScroll();
        lightbox.classList.remove('is-closing');
        anim.cancel();
    }, () => { /* cancelled: opened again */ });
}

if (portrait && lightbox && typeof lightbox.showModal === 'function') {
    portrait.addEventListener('pointerenter', preloadFullPhoto, { once: true });
    portrait.addEventListener('focus', preloadFullPhoto, { once: true });
    portrait.addEventListener('click', openLightbox);
    lightbox.querySelector('[data-lightbox-close]').addEventListener('click', closeLightbox);
    onBackdropClick(lightbox, closeLightbox);
    lightbox.addEventListener('cancel', (e) => { e.preventDefault(); closeLightbox(); }); // Esc
    lightbox.addEventListener('close', restoreScroll); // also when the browser closed it by itself
} else if (portrait) {
    // Very old browsers: just open the photo.
    portrait.addEventListener('click', () => { location.href = FULL_PHOTO; });
}

// ---------- Resume dialog ----------
const dialog = document.getElementById('cvDialog');
const mount = dialog?.querySelector('[data-cv-mount]');
let viewer = null;
let viewerReady = null; // one import + createViewer, however many clicks arrive while viewer.js loads
let pushedHistory = false; // true while our "#resume" history entry is on top
let backPending = false; // history.back() was called and its popstate has not arrived yet

/** @param {{ keyboard?: boolean }} [options] keyboard: opened with Enter, so the pages show a focus ring */
async function openResume({ keyboard = false } = {}) {
    if (!viewerReady) {
        viewerReady = import('./viewer.js').then(({ createViewer }) => createViewer(mount, {
            url: 'cv.pdf',
            fileName: 'Dmitrii_Shapoval_CV.pdf',
            openPageHref: 'cv',
            onClose: requestClose,
        }));
        viewerReady.catch(() => { viewerReady = null; }); // a failed load may be retried
    }
    viewer = await viewerReady;
    if (location.hash !== '#resume') return; // closed with Back while viewer.js was loading
    if (!dialog.open) {
        keepScroll();
        dialog.showModal();
    }
    dialog.classList.remove('is-closing'); // reopened during the fade-out: stay open
    viewer.refit();
    viewer.focus({ keyboard });
}

/** viewer.js could not be loaded: show the /cv page instead, in place of the '#resume' entry. */
function openResumePage() {
    if (location.hash !== '#resume') return; // the user went back while it was loading: stay on the home page
    pushedHistory = false;
    location.replace('cv');
}

/** Close via history when we added an entry, so "back" and the close button behave the same. */
function requestClose() {
    if (pushedHistory) {
        if (backPending) return; // a second click would go back once more and leave the site
        backPending = true;
        history.back(); // -> popstate -> closeResume()
    } else {
        history.replaceState(null, '', location.pathname + location.search);
        closeResume();
    }
}

/** Fades the dialog out; the animationend listener below closes it. */
function closeResume() {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    viewer?.exitFullscreen();
    if (reducedMotion.matches) {
        dialog.close();
        restoreScroll(); // now, not in the 'close' event: that comes after a frame painted cut short
    } else {
        dialog.classList.add('is-closing');
    }
}

if (dialog && typeof dialog.showModal === 'function') {
    document.querySelectorAll('[data-open-cv]').forEach((link) => {
        link.addEventListener('click', (e) => {
            // Respect Ctrl/⌘/Shift/middle-click: open the /cv page as usual.
            if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
            e.preventDefault();
            // A history entry lets the phone's "back" gesture close the viewer. Not a second one when the
            // URL already is #resume (a direct link still loading): Close would then need two clicks, and the
            // second one would leave the site.
            if (!pushedHistory && location.hash !== '#resume') {
                history.pushState({ cv: true }, '', '#resume');
                pushedHistory = true;
            }
            openResume({ keyboard: e.detail === 0 }).catch(openResumePage);
        });
    });

    dialog.addEventListener('cancel', (e) => { // Esc
        e.preventDefault();
        requestClose();
    });
    // The fade-out has finished. The name check skips the ::backdrop fade and the viewer's own animations,
    // and the listener is registered once, so no stale one can close a dialog that was opened again.
    dialog.addEventListener('animationend', (e) => {
        if (e.target !== dialog || e.animationName !== 'dialog-out') return;
        dialog.close();
        restoreScroll();
        dialog.classList.remove('is-closing');
    });
    // Also after the browser closes the dialog by itself (a repeated Esc is not cancelable).
    dialog.addEventListener('close', () => {
        dialog.classList.remove('is-closing');
        restoreScroll();
    });
    onBackdropClick(dialog, requestClose);
    addEventListener('popstate', () => {
        backPending = false;
        if (location.hash === '#resume') { // Forward (or a #resume link) brought the entry back: show it again
            pushedHistory = Boolean(history.state?.cv);
            openResume().catch(openResumePage);
            return;
        }
        pushedHistory = false;
        closeResume();
    });

    // A direct link to https://shapoval.pro/#resume opens the viewer right away. After a reload of our own
    // entry ({ cv: true }), Close goes back through history again instead of leaving a second '/' entry.
    if (location.hash === '#resume') {
        pushedHistory = Boolean(history.state?.cv);
        openResume().catch(openResumePage);
    }
}

// ---------- The rest of a multi-click that closed a dialog ----------
// Its first click closes the dialog: at once with reduced motion, or before a slow second click. The next
// press and click of the same double- or triple-click must not land on the page under it: the theme toggle
// sits under the photo's close button, and the backdrop covers the portrait, the tiles and links.
let multiClickInDialog = false;
function guardMultiClick(e) {
    const inDialog = Boolean(e.target.closest?.('dialog'));
    if (e.detail > 1 && multiClickInDialog && !inDialog) {
        e.preventDefault(); // no word selection, no focus change, no link followed
        e.stopImmediatePropagation();
    } else {
        multiClickInDialog = inDialog;
    }
}
addEventListener('mousedown', guardMultiClick, true);
addEventListener('click', guardMultiClick, true);

// ---------- Year ----------
document.querySelectorAll('.copyright__this-year').forEach((el) => {
    el.textContent = String(new Date().getFullYear());
});
