// Analytics: Google Tag Manager loads for every visitor unless they turned analytics off. "Cookie settings" links
// (data-consent) open a small panel to turn it off or back on; the choice is kept in localStorage.
// An external file, so the strict CSP needs no 'unsafe-inline'.
(() => {
  const GTM_ID = 'GTM-NRNFPSN9';
  const KEY = 'pf-analytics-consent'; // 'granted' | 'denied'

  const read = () => {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  };
  const write = (v) => {
    try {
      localStorage.setItem(KEY, v);
    } catch {
      /* private mode: the choice lasts for this page only */
    }
  };

  let loaded = false;
  const loadGtm = () => {
    if (loaded) return;
    loaded = true;
    const w = window;
    w.dataLayer = w.dataLayer || [];
    w.dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    const s = document.createElement('script');
    s.async = true;
    s.src = `https://www.googletagmanager.com/gtm.js?id=${GTM_ID}`;
    document.head.append(s);
  };

  // Declining after accepting: remove Google Analytics cookies this site set.
  const clearCookies = () => {
    const host = location.hostname;
    const domains = ['', host, `.${host}`, `.${host.split('.').slice(-2).join('.')}`, `.${host.split('.').slice(-3).join('.')}`];
    for (const c of document.cookie.split(';')) {
      const name = c.split('=')[0].trim();
      if (!/^(_ga|_gid|_gat|_gcl)/.test(name)) continue;
      for (const d of domains) document.cookie = `${name}=; Max-Age=0; Path=/${d ? `; Domain=${d}` : ''}`;
    }
  };

  let banner = null;
  const close = () => {
    banner?.remove();
    banner = null;
  };
  const choose = (v) => {
    write(v);
    close();
    if (v === 'granted') loadGtm();
    else {
      clearCookies();
      if (loaded) location.reload(); // stop tags that are already running
    }
  };

  const show = () => {
    if (banner) return banner.querySelector('button')?.focus();
    const on = read() !== 'denied';
    banner = document.createElement('section');
    banner.className = 'consent';
    banner.setAttribute('role', 'region');
    banner.setAttribute('aria-label', 'Analytics cookies');
    const text = document.createElement('p');
    text.append(on ? 'This site uses Google Analytics cookies to see how it’s used. Forms, the demo and the playground never send what you type. ' : 'Google Analytics is turned off for you on this site. ');
    const more = document.createElement('a');
    more.href = '/privacy/#google-analytics';
    more.textContent = 'Privacy policy';
    text.append(more);
    const actions = document.createElement('div');
    actions.className = 'consent-actions';
    const mk = (label, v, primary) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = primary ? 'btn primary' : 'btn';
      b.textContent = label;
      b.addEventListener('click', () => choose(v));
      return b;
    };
    actions.append(on ? mk('Turn off analytics', 'denied', false) : mk('Turn on analytics', 'granted', false), mk(on ? 'Keep on' : 'Keep off', on ? 'granted' : 'denied', true));
    banner.append(text, actions);
    document.body.append(banner);
  };

  const start = () => {
    for (const a of document.querySelectorAll('[data-consent]')) {
      a.addEventListener('click', (e) => {
        e.preventDefault();
        show();
      });
    }
    if (read() !== 'denied') loadGtm();
  };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
