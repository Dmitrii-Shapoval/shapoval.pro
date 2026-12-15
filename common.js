/**
 * Shared helpers for index.html and cv.html.
 * The initial theme is set by a tiny inline script in <head> (before first paint);
 * this module only wires up the toggle button.
 */

const THEME_KEY = 'theme';
const THEME_COLORS = { dark: '#02050b', light: '#eef3fa' };
const root = document.documentElement;
const systemLight = matchMedia('(prefers-color-scheme: light)');

function storedTheme() {
    try { return localStorage.getItem(THEME_KEY); } catch { return null; }
}

function applyTheme(theme) {
    root.dataset.theme = theme;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLORS[theme]);
    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
        const next = theme === 'dark' ? 'light' : 'dark';
        btn.setAttribute('aria-label', `Switch to ${next} theme`);
        btn.title = `Switch to ${next} theme`;
    });
}

export function initTheme() {
    applyTheme(root.dataset.theme === 'light' ? 'light' : 'dark');

    document.querySelectorAll('[data-theme-toggle]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
            applyTheme(next);
            try { localStorage.setItem(THEME_KEY, next); } catch { /* private mode: not persisted */ }
        });
    });

    // Follow the OS theme until the user makes an explicit choice.
    systemLight.addEventListener?.('change', (e) => {
        if (!storedTheme()) applyTheme(e.matches ? 'light' : 'dark');
    });
}

/**
 * "Back" links: return to the previous page of this site when there is one
 * (keeps the scroll position), otherwise follow the link (e.g. opened from Google).
 */
export function initBackLinks() {
    document.querySelectorAll('[data-back]').forEach((link) => {
        link.addEventListener('click', (e) => {
            let fromThisSite = false;
            try { fromThisSite = new URL(document.referrer).origin === location.origin; } catch { /* no referrer */ }
            if (fromThisSite && history.length > 1) {
                e.preventDefault();
                history.back();
            }
        });
    });
}

/** ':focus-visible', or ':focus' where it is unknown (Safari < 15.4): matching an unknown selector throws. */
export const FOCUS_VISIBLE = (() => {
    try {
        document.querySelector(':focus-visible');
        return ':focus-visible';
    } catch {
        return ':focus';
    }
})();

let toastTimer = 0;
let watchingToast = false;
let mouseOnToast = false;

/**
 * Show a short status message at the bottom of the screen.
 * @param {string} message
 * @param {{ label: string, href: string }} [action] optional link button inside the toast
 */
export function toast(message, action) {
    const el = document.querySelector('[data-toast]');
    if (!el) return;
    el.querySelector('[data-toast-text]').textContent = message;
    const button = el.querySelector('[data-toast-action]');
    if (button) {
        button.hidden = !action;
        if (action) {
            button.textContent = action.label;
            button.href = action.href;
        }
    }
    el.classList.add('is-visible');
    // Not while a mouse rests on the toast or the keyboard focus is in it: its action must stay usable.
    // A mouse only, and a visible (keyboard) focus only: on touch screens :hover and the focus stay on the
    // last tapped element, so a tapped toast never hid and kept covering the buttons under it.
    const hide = () => {
        if (mouseOnToast || el.querySelector(FOCUS_VISIBLE)) toastTimer = setTimeout(hide, 1000);
        else el.classList.remove('is-visible');
    };
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hide, action ? 4200 : 2600);
    if (!watchingToast) {
        watchingToast = true;
        // A hovering pointer (mouse, pen) only: a finger tap on a touch laptop neither keeps the toast nor
        // clears a mouse resting on it.
        el.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') mouseOnToast = true; });
        el.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') mouseOnToast = false; });
        // Phones: when the keyboard focus lands on a control under the toast, get out of the way.
        document.addEventListener('focusin', (e) => {
            if (!el.classList.contains('is-visible') || el.contains(e.target)) return;
            requestAnimationFrame(() => {
                const a = e.target.getBoundingClientRect();
                const t = el.getBoundingClientRect();
                if (a.bottom > t.top && a.top < t.bottom && a.right > t.left && a.left < t.right) el.classList.remove('is-visible');
            });
        });
    }
}
