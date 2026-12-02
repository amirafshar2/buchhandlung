// Hash-Router: '#/buch/:id?x=1' → Handler(ctx).
// Nach jedem Seitenwechsel wird nach oben gescrollt und der Fokus auf die
// Hauptüberschrift gesetzt (Screenreader hören so die neue Seite).

const routes = [];
let notFound = null;
let beforeEach = null;
let afterEach = null;
let renderSeq = 0;
let pending = {}; // Optionen für den nächsten Seitenaufbau (scroll, focus)

/** Route registrieren, z. B. route('/buch/:id', handler) */
export function route(pattern, handler) {
  const keys = [];
  const source = pattern
    .replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    .replace(/\/:([a-zA-Z]+)/g, (_, k) => { keys.push(k); return '/([^/]+)'; });
  routes.push({ re: new RegExp(`^${source}/?$`), keys, handler });
}

export function setNotFound(handler) { notFound = handler; }
export function setBeforeEach(fn) { beforeEach = fn; }
export function setAfterEach(fn) { afterEach = fn; }

/** Aktuellen Hash in Pfad + Query zerlegen */
export function parseHash() {
  const h = location.hash.replace(/^#/, '');
  // Nur '#/…' ist eine Route; '#main' o. ä. zählt als Startseite
  const value = h.startsWith('/') ? h : '/';
  const qi = value.indexOf('?');
  const path = qi >= 0 ? value.slice(0, qi) : value;
  const query = new URLSearchParams(qi >= 0 ? value.slice(qi + 1) : '');
  return { path: path || '/', query, full: value };
}

/**
 * Zu einem Pfad wechseln ('/suche?q=…').
 * opts.replace: Verlaufseintrag ersetzen; opts.scroll=false: Position halten;
 * opts.focus: CSS-Selektor, der danach den Fokus bekommt.
 */
export function navigate(path, opts = {}) {
  pending = opts;
  const target = `#${path}`;
  if (opts.replace) {
    history.replaceState(history.state, '', target);
    render();
  } else if (location.hash === target) {
    render();
  } else {
    location.hash = path; // löst 'hashchange' aus
  }
}

function decode(s) {
  try { return decodeURIComponent(s); } catch { return s; }
}

export async function render() {
  const seq = ++renderSeq;
  const opts = pending;
  pending = {};
  const { path, query, full } = parseHash();
  const main = document.getElementById('main');

  let match = null;
  for (const r of routes) {
    const m = r.re.exec(path);
    if (m) {
      const params = {};
      r.keys.forEach((k, i) => { params[k] = decode(m[i + 1]); });
      match = { handler: r.handler, params };
      break;
    }
  }

  const ctx = {
    path,
    query,
    full,
    params: match?.params || {},
    /** false, sobald inzwischen eine neuere Seite angefordert wurde */
    isCurrent: () => seq === renderSeq,
  };

  if (beforeEach && beforeEach(ctx) === false) return;

  if (opts.scroll !== false) {
    // Ohne weiches Scrollen sofort nach oben springen
    const rootStyle = document.documentElement.style;
    rootStyle.scrollBehavior = 'auto';
    window.scrollTo(0, 0);
    rootStyle.scrollBehavior = '';
  }

  try {
    await (match ? match.handler(ctx, main) : notFound?.(ctx, main));
  } catch (err) {
    console.error(err);
  }
  if (!ctx.isCurrent()) return;

  afterEach?.(ctx);

  // Fokusführung
  const target = (opts.focus && main.querySelector(opts.focus)) || null;
  if (target) {
    target.focus({ preventScroll: opts.scroll === false });
  } else if (!opts.keepFocus) {
    const heading = main.querySelector('h1');
    if (heading) {
      if (!heading.hasAttribute('tabindex')) heading.setAttribute('tabindex', '-1');
      heading.focus({ preventScroll: true });
    }
  }
}

export function start() {
  window.addEventListener('hashchange', () => render());
  render();
}
