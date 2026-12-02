// Öffentlich: „Unsere Autorinnen und Autoren“ und die Seite einer Autorin / eines Autors.
// Gezeigt wird nur, wer mindestens ein angenommenes Buch im Shop hat.
import { api } from '../api.js';
import { html, mount, icon, setTitle, errorAlert, emptyState } from '../ui.js';
import { breadcrumbs, productGrid } from '../components.js';
import { initials } from './autor/bereich.js';

export async function renderAutoren(ctx, main) {
  setTitle('Unsere Autorinnen und Autoren');
  mount(main, html`
    <div class="container page">
      ${breadcrumbs([{ label: 'Startseite', href: '#/' }, { label: 'Unsere Autoren' }])}
      <header class="page-head">
        <p class="kicker">Neu bei uns</p>
        <h1 class="page-title" tabindex="-1">Unsere Autorinnen und Autoren</h1>
        <p class="page-sub">Menschen, die sich bei uns vorgestellt haben – und deren Bücher wir mit Überzeugung ins Regal gestellt haben.</p>
      </header>
      <div id="au-body"><div class="skeleton" style="height:240px"></div></div>
      ${joinBanner()}
    </div>`);
  const body = main.querySelector('#au-body');
  let list;
  try {
    list = await api.authors();
  } catch (err) {
    if (!ctx.isCurrent()) return;
    mount(body, errorAlert('Die Autorenliste konnte nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  if (!list.length) {
    mount(body, emptyState({ iconName: 'feather', title: 'Noch niemand hier', text: 'Sobald wir das erste Buch einer Autorin oder eines Autors aufnehmen, stellen wir sie oder ihn hier vor.' }));
    return;
  }
  mount(body, html`
    <ul class="author-grid">
      ${list.map((a) => html`
        <li>
          <a class="author-tile" href="#/autoren/${encodeURIComponent(a.id)}">
            <span class="avatar avatar-lg" aria-hidden="true">${initials(a.name)}</span>
            <span class="author-tile-name">${a.name}</span>
            ${a.city ? html`<span class="muted">${a.city}</span>` : ''}
            <span class="author-tile-bio">${a.bio.length > 160 ? `${a.bio.slice(0, 157)}…` : a.bio}</span>
            <span class="author-tile-foot">${a.books.length === 1 ? '1 Buch' : `${a.books.length} Bücher`} ${icon('arrowRight', { size: 16 })}</span>
          </a>
        </li>`)}
    </ul>`);
}

export async function renderAutor(ctx, main) {
  setTitle('Autor/in');
  mount(main, html`<div class="container page"><div class="skeleton" style="height:320px"></div></div>`);
  let a;
  try {
    a = await api.author(ctx.params.id);
  } catch (err) {
    if (!ctx.isCurrent()) return;
    mount(main, html`<div class="container page">${errorAlert('Diese Seite gibt es nicht.', err.message, html`<p><a href="#/autoren">Zu unseren Autoren</a></p>`)}</div>`);
    return;
  }
  if (!ctx.isCurrent()) return;
  setTitle(a.name);
  mount(main, html`
    <div class="container page">
      ${breadcrumbs([{ label: 'Startseite', href: '#/' }, { label: 'Unsere Autoren', href: '#/autoren' }, { label: a.name }])}
      <section class="author-hero" aria-labelledby="ah-title">
        <span class="avatar avatar-xl" aria-hidden="true">${initials(a.name)}</span>
        <div>
          <p class="kicker">Autor/in bei uns</p>
          <h1 class="page-title" id="ah-title" tabindex="-1">${a.name}</h1>
          ${a.city ? html`<p class="page-sub">${a.city}</p>` : ''}
          <p class="author-hero-bio">${a.bio}</p>
          ${a.website ? html`<p><a href="${a.website}" target="_blank" rel="noopener noreferrer">${a.website.replace(/^https?:\/\//, '')}</a></p>` : ''}
        </div>
      </section>
      <section class="section" aria-labelledby="ab-title">
        <div class="section-head"><h2 class="section-title" id="ab-title">Bücher von ${a.name}</h2></div>
        ${productGrid(a.books, { label: `Bücher von ${a.name}` })}
      </section>
    </div>`);
}

/** Hinweis „Sie schreiben selbst?“ – auf Autoren-, Über-uns- und Startseite */
export function joinBanner() {
  return html`
    <section class="join-banner" aria-labelledby="jb-title">
      <div>
        <p class="kicker">Sie schreiben selbst?</p>
        <h2 class="join-banner-title" id="jb-title">Stellen Sie sich vor – vielleicht steht Ihr Buch bald bei uns.</h2>
      </div>
      <div class="join-banner-actions">
        <a class="btn btn-inverse btn-lg" href="#/autor-werden">${icon('feather', { size: 18 })} Autor werden</a>
        <a class="btn btn-outline-inverse btn-lg" href="#/autor/anmelden">Autorenbereich</a>
      </div>
    </section>`;
}
