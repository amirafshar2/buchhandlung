// Produktdetailseite: großes Cover, Angaben (Story 8), Verfügbarkeit (9), Kaufbereich,
// Merkliste (20), Bewertungen schreiben und lesen (18, 19), weitere Bücher aus dem Fach.
import { api } from '../api.js';
import { navigate } from '../router.js';
import { cart, getRole } from '../store.js';
import { html, mount, icon, setTitle, toast, errorAlert, emptyState, busy } from '../ui.js';
import { coverHtml, productGrid, breadcrumbs, qtyStepper, bindQtyStepper, stockInfo, fachHref, stars, ratingLine } from '../components.js';
import { euro, formatDate } from '../format.js';
import { FREE_SHIPPING_FROM_CENTS, SHIPPING } from '../constants.js';
import { authorCard } from './autor/bereich.js';

export async function renderProduct(ctx, main) {
  // Ladezustand
  mount(main, html`
    <div class="container page" aria-busy="true">
      <div class="product">
        <div class="product-media"><div class="product-stage"><div class="skeleton skeleton-cover" style="width:min(340px,100%)"></div></div></div>
        <div class="product-info">
          <div class="skeleton skeleton-line w-40"></div>
          <div class="skeleton skeleton-line lg w-80" style="height:44px"></div>
          <div class="skeleton skeleton-line w-60"></div>
          <div class="skeleton" style="height:260px;margin-top:24px"></div>
        </div>
      </div>
      <h1 class="visually-hidden">Buch wird geladen</h1>
    </div>`);

  let book;
  try {
    book = await api.book(ctx.params.id);
  } catch (err) {
    if (!ctx.isCurrent()) return;
    setTitle('Buch nicht gefunden');
    mount(main, html`<div class="container page">${err.status === 404
      ? html`<h1 class="visually-hidden">Buch nicht gefunden</h1>${emptyState({
          iconName: 'book',
          title: 'Dieses Buch gibt es nicht (mehr)',
          text: 'Vielleicht wurde es verkauft oder aus dem Sortiment genommen.',
          actions: html`<a class="btn btn-primary" href="#/suche">Zum Sortiment</a>`,
        })}`
      : html`<h1 class="page-title">Fehler</h1>${errorAlert('Das Buch konnte nicht geladen werden.', err.message)}`}</div>`);
    return;
  }
  if (!ctx.isCurrent()) return;

  setTitle(book.title);
  const st = stockInfo(book.stock);
  const inCart = cart.qtyOf(book.id);
  const maxQty = Math.max(1, book.stock);

  mount(main, html`
    <div class="container page">
      ${breadcrumbs([
        { label: 'Startseite', href: '#/' },
        { label: book.category, href: fachHref(book.category) },
        { label: book.title },
      ])}

      <article class="product">
        <div class="product-media">
          <div class="product-stage">${coverHtml(book, { alt: `Cover: ${book.title}`, eager: true })}</div>
        </div>

        <div class="product-info">
          <div>
            <a class="product-cat-link" href="${fachHref(book.category)}">${book.category}</a>
            <h1 class="product-title" tabindex="-1">${book.title}</h1>
            <p class="product-author">von <a href="${book.authorProfile ? `#/autoren/${encodeURIComponent(book.authorProfile.id)}` : `#/suche?q=${encodeURIComponent(book.author)}`}">${book.author}</a></p>
            <button class="link-btn product-rating" type="button" data-scroll-reviews>
              ${book.rating?.count ? ratingLine(book.rating, { size: 16 }) : html`<span class="muted">Noch keine Bewertungen – jetzt bewerten</span>`}
            </button>
          </div>

          <dl class="product-meta">
            <dt>ISBN</dt><dd class="num">${book.isbn}</dd>
            <dt>Fach</dt><dd>${book.category}</dd>
            <dt>Bestand</dt><dd>${st.available ? `${book.stock} Exemplar${book.stock === 1 ? '' : 'e'}` : 'derzeit keiner'}</dd>
            ${book.createdAt ? html`<dt>Im Sortiment seit</dt><dd>${formatDate(book.createdAt)}</dd>` : ''}
          </dl>

          <section class="buybox" aria-label="Kaufen">
            <div>
              <p class="buybox-price price">${euro(book.priceCents)}</p>
              <p class="buybox-price-note">inkl. MwSt., zzgl. Versand – ab ${euro(FREE_SHIPPING_FROM_CENTS)} versandkostenfrei</p>
            </div>

            <p class="buybox-stock stock-note ${st.cls}">
              ${icon(st.available ? (st.cls ? 'alert' : 'check') : 'close', { size: 18, stroke: 2 })}
              ${st.available && !st.cls ? `Sofort lieferbar · ${st.text}` : st.text}
            </p>

            ${st.available ? html`
              <div class="buybox-row">
                <span class="label" id="qty-label">Menge</span>
                ${qtyStepper({ id: 'buy-qty', value: 1, max: maxQty, label: 'Menge' })}
                ${inCart ? html`<span class="hint">${inCart} bereits im Warenkorb</span>` : ''}
              </div>
              <div class="buybox-actions">
                <button class="btn btn-primary btn-lg btn-block" type="button" data-buy-now>Sofort-Kaufen</button>
                <button class="btn btn-outline btn-lg btn-block" type="button" data-add>${icon('cart', { size: 18 })} In den Warenkorb</button>
              </div>` : html`
              <div class="buybox-actions">
                <button class="btn btn-lg btn-block" type="button" disabled>Ausverkauft</button>
                <a class="btn btn-outline btn-block" href="${fachHref(book.category)}">Ähnliche Bücher ansehen</a>
              </div>`}
            <button class="btn btn-ghost btn-block wish-btn" type="button" data-wish aria-pressed="false">
              ${icon('heart', { size: 18 })} <span data-wish-label>Merken</span>
            </button>

            <ul class="buybox-facts">
              <li>${icon('truck', { size: 18 })}<span>${SHIPPING.standard.label}: 3,90 € (ab 50 € kostenlos), ${SHIPPING.standard.text.toLowerCase()}</span></li>
              <li>${icon('bolt', { size: 18 })}<span>${SHIPPING.express.label}: 9,90 €, ${SHIPPING.express.text.toLowerCase()}</span></li>
              <li>${icon('receipt', { size: 18 })}<span>Kauf auf Rechnung, Vorkasse oder PayPal (Demo)</span></li>
            </ul>
          </section>
        </div>
      </article>

      <section class="product-desc" aria-labelledby="desc-title">
        <h2 class="section-title" id="desc-title">Artikel&shy;beschreibung</h2>
        ${book.description
          ? html`<p class="product-desc-text">${book.description}</p>`
          : html`<p class="muted">Zu diesem Buch liegt noch keine Beschreibung vor.</p>`}
        ${book.authorProfile ? html`<div class="product-author-box">${authorCard(book.authorProfile)}</div>` : ''}
      </section>

      <section class="section reviews" id="reviews" aria-labelledby="rv-title">
        <div class="section-head"><h2 class="section-title" id="rv-title" tabindex="-1">Bewertungen</h2></div>
        <div id="rv-body"><div class="skeleton" style="height:120px"></div></div>
      </section>

      <section class="section" aria-labelledby="more-title">
        <div class="section-head">
          <h2 class="section-title" id="more-title">Weitere Bücher aus ${book.category}</h2>
          <a class="section-link" href="${fachHref(book.category)}">Alle ansehen ${icon('arrowRight', { size: 16 })}</a>
        </div>
        <div id="related">${productGrid([], { busy: true })}</div>
      </section>
    </div>`);

  // Kaufbereich
  const stepperEl = main.querySelector('[data-qty]');
  const stepper = stepperEl ? bindQtyStepper(stepperEl) : null;

  main.querySelector('[data-add]')?.addEventListener('click', () => {
    const res = cart.add(book.id, stepper.value, book.stock);
    if (res.added > 0) {
      toast(`${res.added === 1 ? '1 Exemplar' : `${res.added} Exemplare`} von „${book.title}“ im Warenkorb.${res.capped ? ` Mehr als ${res.limit} sind nicht verfügbar.` : ''}`,
        { type: 'success', action: { label: 'Zum Warenkorb', href: '#/warenkorb' } });
    } else {
      toast(`Alle verfügbaren Exemplare (${res.limit}) liegen bereits im Warenkorb.`, { type: 'info', action: { label: 'Zum Warenkorb', href: '#/warenkorb' } });
    }
  });

  // Sofort-Kaufen: gewählte Menge setzen und direkt zur Kasse
  main.querySelector('[data-buy-now]')?.addEventListener('click', () => {
    cart.setQty(book.id, Math.min(stepper.value, book.stock));
    navigate('/kasse');
  });

  // Merkliste (Story 20)
  wireWishlist(ctx, main, book);
  // Bewertungen (Story 18, 19)
  main.querySelector('[data-scroll-reviews]').addEventListener('click', () => {
    const t = main.querySelector('#rv-title');
    t.scrollIntoView({ behavior: 'smooth', block: 'start' });
    t.focus({ preventScroll: true });
  });
  loadReviews(ctx, main, book);

  // Weitere Bücher aus diesem Fach
  try {
    const res = await api.books({ category: book.category, sort: 'newest', pageSize: 6 });
    if (!ctx.isCurrent()) return;
    const related = res.items.filter((b) => b.id !== book.id).slice(0, 5);
    const el = main.querySelector('#related');
    if (related.length) mount(el, productGrid(related, { label: `Weitere Bücher aus ${book.category}` }));
    else main.querySelector('[aria-labelledby="more-title"]').remove();
  } catch {
    main.querySelector('[aria-labelledby="more-title"]')?.remove();
  }
}

// ---------------------------------------------------------------------------
// Merkliste: Knopf zeigt, ob das Buch schon gemerkt ist
// ---------------------------------------------------------------------------
async function wireWishlist(ctx, main, book) {
  const btn = main.querySelector('[data-wish]');
  const label = btn.querySelector('[data-wish-label]');
  let saved = false;
  const show = () => {
    btn.setAttribute('aria-pressed', String(saved));
    btn.classList.toggle('is-on', saved);
    label.textContent = saved ? 'Auf der Merkliste' : 'Merken';
  };
  if (getRole() === 'kunde') {
    try {
      saved = (await api.wishlist()).some((e) => e.bookId === book.id);
    } catch { /* Knopf bleibt nutzbar */ }
    if (!ctx.isCurrent()) return;
    show();
  }
  btn.addEventListener('click', async () => {
    if (getRole() !== 'kunde') {
      toast('Zum Merken bitte anmelden.', { type: 'info' });
      navigate(`/anmelden?weiter=${encodeURIComponent(`/buch/${book.id}`)}`);
      return;
    }
    btn.disabled = true;
    try {
      if (saved) await api.removeFromWishlist(book.id); else await api.addToWishlist(book.id);
      saved = !saved;
      show();
      toast(saved ? `„${book.title}“ steht jetzt auf Ihrer Merkliste.` : `„${book.title}“ wurde von der Merkliste entfernt.`,
        { type: 'success', action: saved ? { label: 'Zur Merkliste', href: '#/merkliste' } : null });
    } catch (err) {
      if (err.status !== 401) toast(err.message, { type: 'error' });
    } finally {
      btn.disabled = false;
    }
  });
}

// ---------------------------------------------------------------------------
// Bewertungen: Durchschnitt, Liste, Formular für angemeldete Kunden
// ---------------------------------------------------------------------------
async function loadReviews(ctx, main, book) {
  const el = main.querySelector('#rv-body');
  let data;
  try {
    data = await api.reviews(book.id);
  } catch (err) {
    if (ctx.isCurrent()) mount(el, errorAlert('Die Bewertungen konnten nicht geladen werden.', err.message));
    return;
  }
  if (!ctx.isCurrent()) return;
  drawReviews(el, book, data);
}

function drawReviews(el, book, data) {
  const own = data.items.find((r) => r.own);
  const kunde = getRole() === 'kunde';
  const avg = String(data.average).replace('.', ',');
  mount(el, html`
    <div class="reviews-layout">
      <div class="reviews-summary">
        ${data.count
          ? html`<p class="reviews-avg">${avg}</p>${stars(data.average, { size: 20 })}<p class="muted">${data.count} ${data.count === 1 ? 'Bewertung' : 'Bewertungen'}</p>`
          : html`<p class="muted">Noch keine Bewertungen. Schreiben Sie die erste!</p>`}
      </div>
      <div class="reviews-main">
        ${kunde ? reviewForm(own) : html`
          <p class="alert">${icon('info', { size: 20 })}<span><a href="#/anmelden?weiter=${encodeURIComponent(`/buch/${book.id}`)}">Melden Sie sich an</a>, um dieses Buch zu bewerten.</span></p>`}
        ${data.items.length ? html`
          <ul class="review-list" aria-label="Rezensionen">
            ${data.items.map((r) => html`
              <li class="review">
                <div class="review-top">${stars(r.stars)}<strong>${r.authorName}</strong>${r.own ? html`<span class="tag tag-muted">Ihre Bewertung</span>` : ''}<span class="muted">${formatDate(r.updatedAt)}</span></div>
                ${r.comment ? html`<p class="review-text">${r.comment}</p>` : ''}
              </li>`)}
          </ul>` : ''}
      </div>
    </div>`);

  const form = el.querySelector('#rv-form');
  if (!form) return;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = form.querySelector('#rv-error');
    err.innerHTML = '';
    const starsValue = Number(form.elements.stars.value);
    if (!starsValue) {
      mount(err, errorAlert('Bitte vergeben Sie 1 bis 5 Sterne.'));
      form.querySelector('input[name="stars"]').focus();
      return;
    }
    const reset = busy(form.querySelector('[type="submit"]'), 'Wird gespeichert …');
    try {
      const next = await api.saveReview(book.id, { stars: starsValue, comment: form.elements.comment.value.trim() });
      toast('Danke! Ihre Bewertung ist gespeichert.', { type: 'success' });
      drawReviews(el, book, next);
      el.querySelector('.review-list')?.focus?.();
    } catch (ex) {
      reset();
      if (ex.status !== 401) mount(err, errorAlert('Bewertung nicht gespeichert', ex.message));
    }
  });
}

function reviewForm(own) {
  const value = own?.stars || 0;
  return html`
    <form class="review-form" id="rv-form" novalidate>
      <h3 class="review-form-title">${own ? 'Ihre Bewertung ändern' : 'Buch bewerten'}</h3>
      <div id="rv-error"></div>
      <fieldset class="star-input">
        <legend class="label">Ihre Sterne</legend>
        ${[5, 4, 3, 2, 1].map((n) => html`
          <input type="radio" id="rv-star-${n}" name="stars" value="${n}" ${n === value ? html`checked` : ''}>
          <label for="rv-star-${n}" title="${n} ${n === 1 ? 'Stern' : 'Sterne'}">${icon('star', { size: 26, stroke: 1.5 })}<span class="visually-hidden">${n} ${n === 1 ? 'Stern' : 'Sterne'}</span></label>`)}
      </fieldset>
      <div class="field">
        <label class="label" for="rv-comment">Kommentar <span class="muted">(freiwillig)</span></label>
        <textarea class="textarea" id="rv-comment" name="comment" rows="3" maxlength="2000">${own?.comment || ''}</textarea>
      </div>
      <button class="btn btn-primary" type="submit">${own ? 'Bewertung aktualisieren' : 'Bewertung abschicken'}</button>
    </form>`;
}
