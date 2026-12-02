// „Wer wir sind“: die Familiengeschichte hinter dem Shop – sechs Personen, drei Generationen.
import { html, mount, icon, setTitle } from '../ui.js';
import { breadcrumbs } from '../components.js';
import { joinBanner } from './autoren.js';
import { initials } from './autor/bereich.js';

const FAMILIE = [
  {
    name: 'Heinrich Lehmann', rolle: 'Gründer & Antiquar', generation: 'Großvater',
    text: 'Hat 1979 mit drei Bananenkisten voller Bücher auf dem Flohmarkt angefangen. Erkennt eine Erstausgabe am Geruch – sagt er jedenfalls.',
  },
  {
    name: 'Margarete Lehmann', rolle: 'Buchbinderin', generation: 'Großmutter',
    text: 'Gibt alten Leinenbänden neue Rücken und neue Fäden. In ihrer Werkstatt im Hinterzimmer wird nichts weggeworfen, was sich noch retten lässt.',
  },
  {
    name: 'Thomas Lehmann', rolle: 'Einkauf & Erstausgaben', generation: 'Vater',
    text: 'Fährt zu Haushaltsauflösungen, Auktionen und Nachlässen. Prüft jedes Exemplar und beschreibt den Zustand ehrlich – jede Lesespur wird genannt.',
  },
  {
    name: 'Sabine Lehmann', rolle: 'Kundschaft, Buchhaltung & Versand', generation: 'Mutter',
    text: 'Beantwortet Ihre Fragen, behält die Zahlen im Blick und packt jedes Paket selbst – in Seidenpapier, mit handgeschriebenem Kärtchen.',
  },
  {
    name: 'Lena Lehmann', rolle: 'Lektorat & Autorenbetreuung', generation: 'Tochter',
    text: 'Studiert Germanistik und liest jede Anfrage, die Autorinnen und Autoren über unseren Autorenbereich schicken. Wenn ein Buch zu uns passt, sagt sie es zuerst.',
    link: { href: '#/autor-werden', label: 'Bei Lena vorstellen' },
  },
  {
    name: 'Jonas Lehmann', rolle: 'Online-Shop & Technik', generation: 'Sohn',
    text: 'Geht noch zur Schule und hat diesen Online-Shop gebaut – mit Datenbank, Kundenkonten und Sendungsverfolgung. Seitdem kommen Bestellungen nicht mehr nur per Telefon.',
  },
];

const CHRONIK = [
  { jahr: '1979', text: 'Heinrich verkauft sonntags Bücher auf dem Flohmarkt – zuerst aus Kisten, dann von einem selbstgebauten Klapptisch.' },
  { jahr: '1984', text: 'Der erste eigene Laden in der Altstadt: zwölf Quadratmeter, ein Ofen und viel zu viele Regale.' },
  { jahr: '1996', text: 'Margarete eröffnet im Hinterzimmer ihre Buchbinderwerkstatt. Seitdem werden beschädigte Schätze bei uns restauriert.' },
  { jahr: '2008', text: 'Thomas und Sabine übernehmen den Laden. Der Schwerpunkt wird klarer: Erstausgaben, Leinenbände, vergriffene Titel.' },
  { jahr: '2021', text: 'Lena stellt die ersten Autorinnen und Autoren aus der Region vor – Lesungen zwischen den Regalen inklusive.' },
  { jahr: '2026', text: 'Jonas bringt „Bücher der besonderen Art“ online. Autorinnen und Autoren können sich jetzt direkt hier vorstellen und ihre Bücher einreichen.' },
];

export function renderUeberUns(ctx, main) {
  setTitle('Wer wir sind');
  mount(main, html`
    <div class="page-about">
      <section class="about-hero" aria-labelledby="ab-title">
        <div class="container about-hero-inner">
          ${breadcrumbs([{ label: 'Startseite', href: '#/' }, { label: 'Wer wir sind' }])}
          <p class="kicker">Familie Lehmann · seit 1979</p>
          <h1 class="hero-title" id="ab-title" tabindex="-1">Sechs Menschen, <em>ein Laden.</em></h1>
          <p class="hero-text">Wir sind eine Familie aus drei Generationen. Was als Flohmarktstand begann, ist heute
            eine kleine Buchhandlung mit Antiquariat, Buchbinderwerkstatt – und diesem Online-Shop.
            Jedes Buch, das Sie hier finden, hat mindestens einer von uns in der Hand gehabt.</p>
          <dl class="hero-facts">
            <div><dt>Familienmitglieder</dt><dd class="num">6</dd></div>
            <div><dt>Generationen</dt><dd class="num">3</dd></div>
            <div><dt>Gegründet</dt><dd class="num">1979</dd></div>
          </dl>
        </div>
      </section>

      <section class="container section" aria-labelledby="fam-title">
        <div class="section-head"><h2 class="section-title" id="fam-title">Das sind wir</h2></div>
        <ul class="family-grid">
          ${FAMILIE.map((p) => html`
            <li class="family-card">
              <div class="family-card-head">
                <span class="avatar avatar-lg" aria-hidden="true">${initials(p.name)}</span>
                <div>
                  <h3 class="family-name">${p.name}</h3>
                  <p class="family-role">${p.rolle}</p>
                </div>
              </div>
              <p class="tag tag-muted family-gen">${p.generation}</p>
              <p class="family-text">${p.text}</p>
              ${p.link ? html`<a class="section-link" href="${p.link.href}">${p.link.label} ${icon('arrowRight', { size: 16 })}</a>` : ''}
            </li>`)}
        </ul>
      </section>

      <section class="container section" aria-labelledby="ch-title">
        <div class="section-head"><h2 class="section-title" id="ch-title">Unsere Geschichte</h2></div>
        <ol class="chronik">
          ${CHRONIK.map((c) => html`
            <li class="chronik-item">
              <span class="chronik-year">${c.jahr}</span>
              <p>${c.text}</p>
            </li>`)}
        </ol>
      </section>

      <section class="container section" aria-label="Was uns wichtig ist">
        <div class="promise">
          <div class="promise-item">${icon('shield', { size: 26, stroke: 1.4 })}<p class="promise-title">Ehrlich beschrieben</p><p class="promise-text">Thomas nennt jede Lesespur – lieber einmal zu genau.</p></div>
          <div class="promise-item">${icon('feather', { size: 26, stroke: 1.4 })}<p class="promise-title">Neue Stimmen</p><p class="promise-text">Lena liest jede Autorenanfrage selbst und antwortet persönlich.</p></div>
          <div class="promise-item">${icon('package', { size: 26, stroke: 1.4 })}<p class="promise-title">Von Hand verpackt</p><p class="promise-text">Sabine packt jedes Paket – mit Seidenpapier und Kärtchen.</p></div>
        </div>
      </section>

      <div class="container">
        <blockquote class="quote">
          <p>„Jedes Buch wartet auf seinen Menschen. Wir sorgen nur dafür, dass sie sich finden.“</p>
          <footer>Heinrich Lehmann, Gründer</footer>
        </blockquote>
        ${joinBanner()}
      </div>
    </div>`);
}
