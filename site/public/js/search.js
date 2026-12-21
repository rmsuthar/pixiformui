// Client-side documentation search (progressive enhancement, zero inline script/style).
(() => {
  const aside = document.querySelector('.docs-side');
  if (!aside) return;

  const box = document.createElement('div');
  box.className = 'docs-search';
  box.innerHTML =
    '<label class="sr-only" for="docs-search-input">Search documentation</label>' +
    '<input id="docs-search-input" type="search" placeholder="Search docs (/)" autocomplete="off" spellcheck="false" />' +
    '<div class="docs-search-results" role="region" aria-live="polite" hidden></div>';
  aside.prepend(box);

  const input = /** @type {HTMLInputElement} */ (box.querySelector('#docs-search-input'));
  const results = /** @type {HTMLDivElement} */ (box.querySelector('.docs-search-results'));
  let indexPromise = null;
  let indexData = null;

  function loadIndex() {
    if (indexData) return Promise.resolve(indexData);
    if (!indexPromise) {
      indexPromise = fetch('/docs/search-index.json')
        .then((r) => (r.ok ? r.json() : []))
        .then((data) => {
          indexData = Array.isArray(data) ? data : [];
          return indexData;
        })
        .catch(() => []);
    }
    return indexPromise;
  }

  function esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  }

  function score(entry, terms) {
    const title = entry.title.toLowerCase();
    const desc = (entry.description || '').toLowerCase();
    const headings = (entry.headings || []).join(' ').toLowerCase();
    const text = (entry.text || '').toLowerCase();
    let pts = 0;
    for (const t of terms) {
      let matched = 0;
      if (title.includes(t)) matched += 10;
      if (headings.includes(t)) matched += 5;
      if (desc.includes(t)) matched += 3;
      if (text.includes(t)) matched += 1;
      if (!matched) return 0;
      pts += matched;
    }
    return pts;
  }

  function render(q) {
    const trimmed = q.trim().toLowerCase();
    if (!trimmed) {
      results.hidden = true;
      results.innerHTML = '';
      return;
    }
    const terms = trimmed.split(/\s+/).filter(Boolean);
    loadIndex().then((entries) => {
      if (input.value.trim().toLowerCase() !== trimmed) return;
      const matches = entries
        .map((e) => ({ e, s: score(e, terms) }))
        .filter((x) => x.s > 0)
        .sort((a, b) => b.s - a.s)
        .slice(0, 8);
      if (!matches.length) {
        results.innerHTML = '<p class="docs-search-empty">No matching docs.</p>';
      } else {
        results.innerHTML =
          '<ul>' +
          matches
            .map(
              ({ e }) =>
                `<li><a href="${esc(e.url)}"><b>${esc(e.nav || e.title)}</b><span>${esc(e.description || '')}</span></a></li>`,
            )
            .join('') +
          '</ul>';
      }
      results.hidden = false;
    });
  }

  input.addEventListener('focus', () => loadIndex());
  input.addEventListener('input', () => render(input.value));
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      input.value = '';
      render('');
      input.blur();
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || e.target?.isContentEditable) return;
    e.preventDefault();
    input.focus();
  });
  document.addEventListener('click', (e) => {
    if (!box.contains(e.target)) results.hidden = true;
  });
})();
