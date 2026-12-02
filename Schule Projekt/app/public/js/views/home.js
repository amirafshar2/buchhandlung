// Startseite: Bühne mit Bücherstapel, Fächer-Kacheln, Neuheiten, Versprechen.
import { api } from '../api.js';
import { html, mount, icon, setTitle, errorAlert } from '../ui.js';
import { coverHtml, productGrid, bookHref, fachHref } from '../components.js';
import { num } from '../format.js';
import { joinBanner } from './autoren.js';

export async function renderHome(ctx, main) {
  setTitle('');
  mount(main, html`
    <div class="page-home">
      <section class="hero" aria-labelledby="hero-title">
        <div class="container hero-inner">
          <div class="hero-copy">
            <p class="kicker">Buchhandlung &amp; Antiquariat</p>
            <h1 class="hero-title" id="hero-title" tabindex="-1">Bücher, die <em>bleiben.</em></h1>
            <p class="hero-text">Erstausgaben, Leinenbände und vergriffene Titel – jedes Exemplar geprüft, beschrieben und mit Sorgfalt verpackt. Für Leserinnen und Leser, die mehr suchen als den nächsten Bestseller.</p>
            <div class="hero-actions">
              <a class="btn btn-primary btn-lg" href="#/suche">Sortiment entdecken ${icon('arrowRight', { size: 18 })}</a>
              <button class="btn btn-outline btn-lg" type="button" data-scroll-to="faecher">Nach Fächern stöbern</button>
            </div>
            <dl class="hero-facts" id="hero-facts">
              <div><dt>Titel im Sortiment</dt><dd class="num">–</dd></div>
              <div><dt>Fächer</dt><dd class="num">–</dd></div>
              <div><dt>Versandkostenfrei ab</dt><dd class="num">50&nbsp;€</dd></div>
            </dl>
          </div>
          <div class="hero-stack" id="hero-stack">
            <div class="hero-book"><div class="skeleton skeleton-cover"></div></div>
            <div class="hero-book"><div class="skeleton skeleton-cover"></div></div>
            <div class="hero-book"><div class="skeleton skeleton-cover"></div></div>
          </div>
        </div>
      </section>

      <section class="container section" id="faecher" aria-labelledby="faecher-title" tabindex="-1">
        <div class="section-head">
          <h2 class="section-title" id="faecher-title">Nach Fächern</h2>
          <a class="section-link" href="#/suche">Alle Bücher ${icon('arrowRight', { size: 16 })}</a>
        </div>
        <div id="home-cats"><ul class="cat-grid">${Array.from({ length: 4 }, () => html`<li><div class="cat-tile"><div class="skeleton skeleton-line w-40"></div><div class="skeleton skeleton-line lg w-80"></div></div></li>`)}</ul></div>
      </section>

      <section class="container" aria-labelledby="neu-title">
        <div class="section-head">
          <h2 class="section-title" id="neu-title">Neu eingetroffen</h2>
          <a class="section-link" href="#/suche?sort=newest">Alle Neuheiten ${icon('arrowRight', { size: 16 })}</a>
        </div>
        <div id="home-new">${productGrid([], { busy: true, label: 'Neu eingetroffen' })}</div>
      </section>

      <section class="container section" aria-label="Unser Versprechen">
        <div class="promise">
          <div class="promise-item">${icon('shield', { size: 26, stroke: 1.4 })}<p class="promise-title">Geprüfte Exemplare</p><p class="promise-text">Zustand ehrlich beschrieben – jede Lesespur wird genannt.</p></div>
          <div class="promise-item">${icon('truck', { size: 26, stroke: 1.4 })}<p class="promise-title">Versandkostenfrei ab 50 €</p><p class="promise-text">Sonst 3,90 €, Express für 9,90 €.</p></div>
          <div class="promise-item">${icon('receipt', { size: 26, stroke: 1.4 })}<p class="promise-title">Kauf auf Rechnung</p><p class="promise-text">Erst lesen, dann zahlen – oder per Vorkasse.</p></div>
        </div>
      </section>

      <section class="container section" aria-labelledby="fam-teaser-title">
        <div class="family-teaser">
          <div>
            <p class="kicker">Wer wir sind</p>
            <h2 class="section-title" id="fam-teaser-title">Eine Familie, drei Generationen, ein Laden</h2>
            <p class="family-teaser-text">Was 1979 mit drei Bananenkisten auf dem Flohmarkt begann, führen heute sechs Lehmanns gemeinsam –
              vom Großvater, der Erstausgaben aufspürt, bis zum Sohn, der diesen Shop gebaut hat.</p>
            <a class="btn btn-outline" href="#/wer-wir-sind">Unsere Geschichte ${icon('arrowRight', { size: 16 })}</a>
          </div>
          <ul class="family-dots" aria-label="Familie Lehmann">
            ${['HL', 'ML', 'TL', 'SL', 'LL', 'JL'].map((i) => html`<li class="avatar avatar-lg" aria-hidden="true">${i}</li>`)}
          </ul>
        </div>
      </section>

      <section class="container" aria-label="Zitat">
        <blockquote class="quote">
          <p>„Ein Raum ohne Bücher ist wie ein Körper ohne Seele.“</p>
          <footer>Marcus Tullius Cicero</footer>
        </blockquote>
        ${joinBanner()}
      </section>
    </div>
  `);

  // „Nach Fächern stöbern" scrollt sanft (Hash-Anker würden den Router stören)
  main.querySelector('[data-scroll-to]')?.addEventListener('click', () => {
    const target = document.getElementById('faecher');
    target.scrollIntoView({ block: 'start' });
    target.focus({ preventScroll: true });
  });

  const [catsRes, newRes] = await Promise.allSettled([
    api.categories(),
    api.books({ sort: 'newest', pageSize: 10 }),
  ]);
  if (!ctx.isCurrent()) return;

  // Kennzahlen + Bücherstapel
  const facts = main.querySelectorAll('#hero-facts dd');
  if (newRes.status === 'fulfilled') facts[0].textContent = num(newRes.value.total);
  if (catsRes.status === 'fulfilled') facts[1].textContent = num(catsRes.value.filter((c) => c.count > 0).length);

  const stack = main.querySelector('#hero-stack');
  const heroBooks = newRes.status === 'fulfilled' ? newRes.value.items.slice(0, 3) : [];
  if (heroBooks.length === 3) {
    // Reihenfolge: links, Mitte (vorn), rechts
    mount(stack, html`${heroBooks.map((b) => html`
      <a class="hero-book" href="${bookHref(b.id)}" aria-label="${b.title} von ${b.author}">${coverHtml(b, { eager: true })}</a>`)}`);
  } else {
    stack.hidden = true;
  }

  // Fächer
  const catsEl = main.querySelector('#home-cats');
  if (catsRes.status === 'fulfilled') {
    const cats = catsRes.value.filter((c) => c.count > 0);
    mount(catsEl, cats.length ? html`
      <ul class="cat-grid">
        ${cats.map((c, i) => html`
          <li>
            <a class="cat-tile" href="${fachHref(c.name)}">
              <span class="cat-tile-top"><span>${String(i + 1).padStart(2, '0')}</span>${icon('book', { size: 18, stroke: 1.4 })}</span>
              <span class="cat-tile-name">${c.name}</span>
              <span class="cat-tile-foot"><span>${c.count === 1 ? '1 Titel' : `${num(c.count)} Titel`}</span>${icon('arrowRight', { size: 16 })}</span>
            </a>
          </li>`)}
      </ul>` : html`<p class="muted">Noch keine Fächer vorhanden.</p>`);
  } else {
    mount(catsEl, errorAlert('Fächer konnten nicht geladen werden.', catsRes.reason?.message));
  }

  // Neuheiten
  const newEl = main.querySelector('#home-new');
  if (newRes.status === 'fulfilled') {
    mount(newEl, newRes.value.items.length
      ? productGrid(newRes.value.items, { label: 'Neu eingetroffen' })
      : html`<p class="muted">Noch keine Bücher im Sortiment.</p>`);
  } else {
    mount(newEl, errorAlert('Bücher konnten nicht geladen werden.', newRes.reason?.message));
  }
}
