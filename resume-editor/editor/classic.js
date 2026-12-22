/** Rearranges the text for the old look: the order of the sections and of the jobs, a job's dates beside the stack. */
export function classic(text) {
  const $ = (s, root = text) => root.querySelector(s), $$ = (s, root = text) => [...root.querySelectorAll(s)];
  for (const el of $$('article > p:not(.meta), li')) if (!el.textContent.trim()) el.remove();
  $('aside').append(...$$('.objective'));
  for (const summary of $$('.summary')) $('main').insertBefore(summary, $('main > .additional'));
  for (const job of $$('.experience article').reverse()) job.parentElement.append(job); // the oldest first
  for (const date of $$('.updated')) date.innerHTML = `<a href="https://shapoval.pro/cv">${date.innerHTML}</a>`; // to the latest version
  for (const p of $$('.skill p')) p.innerHTML = p.innerHTML.replace(/\w+(-\w+){2,}/g, '<span style="white-space: nowrap">$&</span>'); // names like react-native-webview stay whole
  for (const br of $$('h3 br')) br.replaceWith(' | ');
  for (const br of $$('li br, section > p br')) br.insertAdjacentHTML('afterend', '<span class="tab"></span>');

  for (const article of $$('article')) {
    const [h4, time, meta] = ['h4', 'time', '.meta'].map((s) => $(s, article)), job = article.closest('.experience');
    if (!meta) continue;
    const lines = meta.innerHTML.split('<br>');
    if (job && h4 && lines[1]) h4.insertAdjacentHTML('beforeend', ` <span data-n="${meta.dataset.n}">(${lines.shift()})</span>`); // KART (Startup in ...)
    const [what, ...terms] = lines.shift().split(' · '), grey = (html, name = '') => (html ? `<i class="${name}">${html}</i>` : '');
    meta.innerHTML = [what, time?.textContent && time.outerHTML].filter(Boolean).join(' | ') + grey(terms.join(' · '), job ? '' : 'same') + grey(lines.join('<br>'));
    time?.remove();
  }
}
