// Suche / Fach-Seite: Filter-Seitenleiste, Sortierung, Ergebnisanzahl,
// Seitenwechsel. Alle Filter stehen in der Hash-URL, damit Zurück/Teilen klappt.
import { api } from '../api.js';
import { navigate } from '../router.js';
import { html, mount, icon, setTitle, errorAlert, emptyState } from '../ui.js';
import { productGrid, pagination, breadcrumbs } from '../components.js';
import { num, euro, parseEuroNumber } from '../format.js';
import { SORTS } from '../constants.js';

const PAGE_SIZE = 24;

/** Filterzustand aus der Route lesen */
function readFilters(ctx) {
  const q = ctx.query;
  const text = (q.get('q') || '').trim();
  const sortParam = q.get('sort');
  return {
    q: text,
    fach: ctx.params.name ?? (q.get('fach') || ''),
    min: (q.get('min') || '').trim(),
    max: (q.get('max') || '').trim(),
    lieferbar: q.get('lieferbar') === '1',
    sort: SORTS.some((s) => s.value === sortParam) ? sortParam : (text ? 'relevance' : 'newest'),
    seite: Math.max(1, Number.parseInt(q.get('seite'), 10) || 1),
  };
}

/** Filterzustand → Hash-Pfad */
function toPath(f) {
  const sp = new URLSearchParams();
  if (f.q) sp.set('q', f.q);
  if (f.fach) sp.set('fach', f.fach);
  if (f.min) sp.set('min', f.min);
  if (f.max) sp.set('max', f.max);
  if (f.lieferbar) sp.set('lieferbar', '1');
  if (f.sort && f.sort !== (f.q ? 'relevance' : 'newest')) sp.set('sort', f.sort);
  if (f.seite > 1) sp.set('seite', String(f.seite));
  const s = sp.toString();
  return s ? `/suche?${s}` : '/suche';
}

// Mobiles Filterpanel bleibt über Neuaufbauten hinweg offen/zu
let panelOpen = false;

export async function renderListing(ctx, main) {
  const f = readFilters(ctx);
  const title = f.q ? `Ergebnisse für „${f.q}“` : (f.fach || 'Alle Bücher');
  setTitle(f.q ? `Suche: ${f.q}` : (f.fach || 'Alle Bücher'));

  const minNum = parseEuroNumber(f.min);
  const maxNum = parseEuroNumber(f.max);
  const activeCount = [f.fach, f.min, f.max, f.lieferbar].filter(Boolean).length;

  const crumbs = [{ label: 'Startseite', href: '#/' }];
  if (f.fach && f.q) crumbs.push({ label: f.fach, href: `#/fach/${encodeURIComponent(f.fach)}` });
  crumbs.push({ label: f.q ? `Suche „${f.q}“` : (f.fach || 'Alle Bücher') });

  mount(main, html`
    <div class="container page">
      ${breadcrumbs(crumbs)}
      <header class="listing-head">
        <div>
          <h1 class="page-title" tabindex="-1">${title}</h1>
          ${f.q && f.fach ? html`<p class="page-sub">im Fach ${f.fach}</p>` : ''}
        </div>
      </header>

      <div class="listing-layout">
        <aside class="filters ${panelOpen ? 'is-open' : ''}" aria-label="Filter">
          <button class="btn btn-outline filter-toggle" type="button" aria-expanded="${panelOpen}" aria-controls="filter-panel">
            ${icon('filter', { size: 18 })} Filter${activeCount ? html` <span class="tag tag-solid">${activeCount}</span>` : ''}
          </button>
          <form class="filter-panel" id="filter-panel" novalidate>
            <fieldset class="filter-group">
              <legend class="filter-legend">Fach</legend>
              <ul class="filter-options" id="filter-cats">
                <li><span class="skeleton skeleton-line w-80"></span></li>
                <li><span class="skeleton skeleton-line w-60"></span></li>
                <li><span class="skeleton skeleton-line w-80"></span></li>
              </ul>
            </fieldset>

            <fieldset class="filter-group">
              <legend class="filter-legend">Preis</legend>
              <div class="price-range">
                <div class="field">
                  <label class="label" for="f-min">von (€)</label>
                  <input class="input" id="f-min" name="min" inputmode="decimal" autocomplete="off" placeholder="0" value="${f.min}" ${Number.isNaN(minNum) ? html`aria-invalid="true"` : ''}>
                </div>
                <span class="price-range-sep" aria-hidden="true">–</span>
                <div class="field">
                  <label class="label" for="f-max">bis (€)</label>
                  <input class="input" id="f-max" name="max" inputmode="decimal" autocomplete="off" placeholder="beliebig" value="${f.max}" ${Number.isNaN(maxNum) ? html`aria-invalid="true"` : ''}>
                </div>
              </div>
              <p class="field-error" id="price-error" ${Number.isNaN(minNum) || Number.isNaN(maxNum) ? '' : html`hidden`}>${icon('alert', { size: 16, stroke: 2.2 })}<span>Bitte nur Zahlen wie 12,50 eingeben.</span></p>
            </fieldset>

            <fieldset class="filter-group">
              <legend class="filter-legend">Verfügbarkeit</legend>
              <label class="check"><input type="checkbox" name="lieferbar" value="1" ${f.lieferbar ? html`checked` : ''}> Nur lieferbare Bücher</label>
            </fieldset>

            <div class="filter-actions">
              <button class="btn btn-primary btn-sm" type="submit">Filter anwenden</button>
              ${activeCount ? html`<button class="btn btn-ghost btn-sm" type="button" data-reset>Alle Filter zurücksetzen</button>` : ''}
            </div>
          </form>
        </aside>

        <section class="results" aria-labelledby="result-count">
          <div class="results-toolbar">
            <p class="result-count" id="result-count" aria-live="polite">Wird geladen …</p>
            <div class="sort-control">
              <label for="f-sort">Sortieren:</label>
              <select class="select select-sm" id="f-sort">
                ${SORTS.map((s) => html`<option value="${s.value}" ${s.value === f.sort ? html`selected` : ''}>${s.label}</option>`)}
              </select>
            </div>
          </div>
          ${activeFilterChips(f)}
          <div id="results">${productGrid([], { busy: true })}</div>
          <div id="pager"></div>
        </section>
      </div>
    </div>
  `);

  wire(main, f);

  // Fächer und Bücher parallel laden
  const apiParams = {
    q: f.q,
    category: f.fach,
    minPrice: Number.isFinite(minNum) ? minNum : '',
    maxPrice: Number.isFinite(maxNum) ? maxNum : '',
    inStock: f.lieferbar ? 1 : '',
    sort: f.sort,
    page: f.seite,
    pageSize: PAGE_SIZE,
  };
  const [catsRes, booksRes] = await Promise.allSettled([api.categories(), api.books(apiParams)]);
  if (!ctx.isCurrent()) return;

  renderCategoryOptions(main, f, catsRes);

  const resultsEl = main.querySelector('#results');
  const countEl = main.querySelector('#result-count');
  if (booksRes.status === 'rejected') {
    countEl.textContent = '';
    mount(resultsEl, errorAlert('Die Bücher konnten nicht geladen werden.', booksRes.reason?.message));
    return;
  }

  const { items, total, page = f.seite, pageSize = PAGE_SIZE } = booksRes.value;

  // Seite jenseits des Endes → zur letzten gültigen Seite
  if (!items.length && total > 0 && f.seite > 1) {
    navigate(toPath({ ...f, seite: Math.ceil(total / pageSize) }), { replace: true });
    return;
  }

  const from = total ? (page - 1) * pageSize + 1 : 0;
  const to = Math.min(total, page * pageSize);
  mount(countEl, total
    ? html`<strong>${num(total)}</strong> ${total === 1 ? 'Ergebnis' : 'Ergebnisse'}${total > pageSize ? html` · ${num(from)}–${num(to)} angezeigt` : ''}`
    : html`Keine Ergebnisse`);

  if (!items.length) {
    mount(resultsEl, emptyState({
      iconName: 'search',
      title: 'Nichts gefunden',
      text: f.q
        ? `Zu „${f.q}“ gibt es mit den gewählten Filtern keine Treffer. Prüfen Sie die Schreibweise oder lockern Sie die Filter.`
        : 'Mit den gewählten Filtern gibt es keine Treffer.',
      actions: html`
        ${activeCount || f.q ? html`<a class="btn btn-primary" href="#/suche">Alle Bücher anzeigen</a>` : ''}
        <a class="btn btn-outline" href="#/">Zur Startseite</a>`,
    }));
    return;
  }

  mount(resultsEl, productGrid(items, { label: 'Suchergebnisse' }));
  mount(main.querySelector('#pager'), pagination({
    page, pageSize, total,
    hrefFor: (p) => `#${toPath({ ...f, seite: p })}`,
  }));
}

/** Entfernbare Chips der aktiven Filter (eBay-Stil) */
function activeFilterChips(f) {
  const chips = [];
  if (f.q) chips.push({ label: `„${f.q}“`, path: toPath({ ...f, q: '', seite: 1 }) });
  if (f.fach) chips.push({ label: `Fach: ${f.fach}`, path: toPath({ ...f, fach: '', seite: 1 }) });
  const min = parseEuroNumber(f.min);
  const max = parseEuroNumber(f.max);
  if (Number.isFinite(min) || Number.isFinite(max)) {
    const label = Number.isFinite(min) && Number.isFinite(max)
      ? `${euro(min * 100)} – ${euro(max * 100)}`
      : Number.isFinite(min) ? `ab ${euro(min * 100)}` : `bis ${euro(max * 100)}`;
    chips.push({ label: `Preis: ${label}`, path: toPath({ ...f, min: '', max: '', seite: 1 }) });
  }
  if (f.lieferbar) chips.push({ label: 'Nur lieferbar', path: toPath({ ...f, lieferbar: false, seite: 1 }) });
  if (!chips.length) return '';
  return html`
    <ul class="chips active-filters" aria-label="Aktive Filter">
      ${chips.map((c) => html`<li><a class="chip" href="#${c.path}" aria-label="Filter entfernen: ${c.label}">${c.label}${icon('close', { size: 14, stroke: 2 })}</a></li>`)}
    </ul>`;
}

function renderCategoryOptions(main, f, catsRes) {
  const list = main.querySelector('#filter-cats');
  if (catsRes.status !== 'fulfilled') {
    mount(list, html`<li class="hint">Fächer nicht verfügbar.</li>`);
    return;
  }
  const cats = catsRes.value.filter((c) => c.count > 0 || c.name === f.fach);
  mount(list, html`
    <li><label class="filter-option"><input type="radio" name="fach" value="" ${!f.fach ? html`checked` : ''}><span class="filter-option-name">Alle Fächer</span></label></li>
    ${cats.map((c) => html`
      <li><label class="filter-option">
        <input type="radio" name="fach" value="${c.name}" ${c.name === f.fach ? html`checked` : ''}>
        <span class="filter-option-name">${c.name}</span>
        <span class="filter-count">${num(c.count)}</span>
      </label></li>`)}`);
}

function wire(main, f) {
  const form = main.querySelector('#filter-panel');
  const aside = main.querySelector('.filters');
  const toggle = main.querySelector('.filter-toggle');

  toggle.addEventListener('click', () => {
    panelOpen = !aside.classList.contains('is-open');
    aside.classList.toggle('is-open', panelOpen);
    toggle.setAttribute('aria-expanded', String(panelOpen));
  });

  // Aktuellen Formularstand lesen; null bei ungültigem Preis
  const collect = () => {
    const data = new FormData(form);
    const min = String(data.get('min') || '').trim();
    const max = String(data.get('max') || '').trim();
    const bad = Number.isNaN(parseEuroNumber(min)) || Number.isNaN(parseEuroNumber(max));
    form.querySelector('#price-error').hidden = !bad;
    const mark = (el, invalid) => (invalid ? el.setAttribute('aria-invalid', 'true') : el.removeAttribute('aria-invalid'));
    mark(form.querySelector('#f-min'), Number.isNaN(parseEuroNumber(min)));
    mark(form.querySelector('#f-max'), Number.isNaN(parseEuroNumber(max)));
    if (bad) return null;
    return {
      ...f,
      fach: data.has('fach') ? String(data.get('fach')) : f.fach,
      min, max,
      lieferbar: data.get('lieferbar') === '1',
      seite: 1,
    };
  };

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const next = collect();
    if (!next) { form.querySelector('[aria-invalid]')?.focus(); return; }
    navigate(toPath(next));
  });

  // Fach und Verfügbarkeit wirken sofort; Fokus bleibt am Bedienelement
  form.addEventListener('change', (e) => {
    const t = e.target;
    if (t.name !== 'fach' && t.name !== 'lieferbar') return;
    const next = collect();
    if (!next) return;
    const sel = t.name === 'fach'
      ? `#filter-panel input[name="fach"][value="${CSS.escape(t.value)}"]`
      : '#filter-panel input[name="lieferbar"]';
    navigate(toPath(next), { scroll: false, focus: sel });
  });

  form.querySelector('[data-reset]')?.addEventListener('click', () => {
    navigate(toPath({ q: f.q, fach: '', min: '', max: '', lieferbar: false, sort: f.sort, seite: 1 }));
  });

  main.querySelector('#f-sort').addEventListener('change', (e) => {
    navigate(toPath({ ...f, sort: e.target.value, seite: 1 }), { scroll: false, focus: '#f-sort' });
  });
}
