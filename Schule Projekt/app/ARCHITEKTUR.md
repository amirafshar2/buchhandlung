# Bücher der besonderen Art – Architektur & API-Vertrag

Verbindlicher Vertrag zwischen Backend und Frontend. Alles Deutsch in der Oberfläche.

## Rahmen
- **Muss auf macOS und Windows laufen.** Pfade nur über `node:path`/`fileURLToPath`, nie `/` zusammenkleben; keine Shell-Aufrufe; Dateinamen mit Umlauten/Leerzeichen im Projektpfad müssen funktionieren; `fs.rename` auf Windows bei EPERM/EBUSY kurz wiederholen.
- Node.js ≥ 20. **Einzige npm-Abhängigkeit: `mysql2`** (MySQL-Treiber). Kein Build-Schritt. Die Startdateien führen beim ersten Start `npm install` aus.
- ES-Module: `app/package.json` enthält `{"type":"module"}`.
- Server: `node app/server/server.js`, Port aus `PORT` (Standard **3456**), bindet an `127.0.0.1`.
- **Datenbank: MySQL 8** (oder MariaDB 10.5+). Zugangsdaten in `app/data/config.json` unter `"datenbank"`. Der Server legt Datenbank und Tabellen beim Start selbst an (`app/server/db/schema.sql`) und spielt die Startbücher aus `data/seed/books.json` **einmalig** ein (Merker in Tabelle `meta`).
- MySQL nicht erreichbar → deutsche Meldung, Exit-Code **3**.
- Schichten: Routen sprechen nur mit Services, Services nur mit Repositories. Repositories haben eine async-Schnittstelle (`findAll(filter)`, `findById(id)`, `create(obj)`, `update(id, patch)`, `delete(id)`); `filter` ist ein Objekt (→ `WHERE feld = ?`) oder eine Funktion.
- Speicherart wird an genau einer Stelle gewählt: `app/server/repositories/index.js`
  - `mysql` – Normalbetrieb (`SqlRepository`, `OrderSqlRepository`)
  - `json` – ohne Datenbankserver, JSON-Dateien in `app/data/` (`JsonFileRepository`)
  - `sqlite` – nur für Tests: dieselbe SQL-Schicht mit dem eingebauten `node:sqlite`
  - Umschalten per `"datenbank": {"typ": "…"}` oder Umgebungsvariable `BDA_DB`.

## Startdateien (Hauptordner)
Nur Windows-Startdateien (`.cmd`). Auf dem Mac im Ordner `app` mit `npm start` (bzw. `BDA_DB=sqlite node server/server.js` ohne MySQL) starten.
- `LocalHostStart.cmd` – Server im Vordergrund starten.
- `Bücher der besonderen Art.cmd` – Server bei Bedarf im Hintergrund starten (Log `app/data/server.log`), dann Browser öffnen.
- Beide installieren `mysql2`, falls `app/node_modules/mysql2` fehlt.
- `Server-starten-nosql.cmd` (nur Windows) – ohne MySQL: `BDA_DB=sqlite` (Datei `app/data/test.sqlite`), bei Node.js ohne `node:sqlite` `BDA_DB=json`; kein `npm install` nötig. Server läuft in eigenem Fenster, danach öffnet sich der Browser.
`.cmd`-Dateien: UTF-8 ohne BOM, CRLF, `chcp 65001`.

## Ordner
```
app/
  package.json            Version (einzige Stelle), Abhängigkeit mysql2, Skripte start / test / test:sql
  server/
    server.js             HTTP-Server, statische Dateien aus app/public, /api-Router, /uploads/*
    config.js             Port, Pfade, Admin-Passwort, Datenbank (aus data/config.json)
    db/                   schema.sql (MySQL-Tabellen), connection.js (MySQL bzw. SQLite für Tests)
    http/                 router.js (Sitzung je Anfrage, Rollen admin/kunde), helpers, static
    routes/               books, categories, orders, auth, uploads, customers, wishlist
    services/             book, order, auth, customer, review, wishlist, mail, upload, validation
    repositories/         index.js, SqlRepository.js, JsonFileRepository.js
  data/
    config.json, seed/books.json, seed/orders.json ([]), uploads/ (Cover-Dateien)
  public/                 index.html, css/, js/ (ES-Module, Hash-Router), assets/
  tests/                  node:test
```

## Tabellen (MySQL) / Datenmodelle
| Tabelle | Inhalt |
|---|---|
| `books` | Bücher (`id`, `title`, `author`, `category`, `isbn`, `price_cents`, `description`, `stock`, `cover`, Zeiten) |
| `customers` | Kundenkonten; `email` eindeutig; Passwort nur als scrypt-Hash; gespeicherte Adresse |
| `orders` | Bestellkopf mit Lieferadresse, Versand, Zahlung, Summen, `estimated_delivery`, Zeitstempel je Status |
| `order_items` | Positionen (Titel/Autor/Preis als Momentaufnahme) |
| `reviews` | Bewertung 1–5 Sterne + Kommentar; je Kunde und Buch eine |
| `wishlist` | Merkliste; je Kunde und Buch ein Eintrag |
| `authors` | Autorenkonten mit Vorstellung (`city`, `website`, `bio`); `email` eindeutig; Passwort als scrypt-Hash |
| `author_requests` | Anfragen „Nimmt der Shop mein Buch auf?“ (`ANF-2026-00001`, Buchdaten, Leseprobe, Wunschpreis, Auflage, Status, Admin-Notiz, `book_id` nach Annahme) |
| `sessions` | Anmeldungen (SHA-256 des Tokens, Rolle gast/kunde/autor/admin, `customer_id` bzw. `author_id`, Ablauf 8 h) |
| `password_resets` | Links zum Zurücksetzen (Hash, 1 h gültig, einmal benutzbar) |
| `mails` | Versendete E-Mails (Demo-Postfach statt Mailserver) |
| `meta` | Verwaltungswerte, z. B. „Startdaten eingespielt“ |

Im Programm sind Felder camelCase (`priceCents`), in MySQL snake_case (`price_cents`); Zeiten sind ISO-Strings (UTC), in MySQL `DATETIME(3)`.

**Book** (+ `rating: { average, count }` in Antworten)
Validierung: title/author/category Pflicht (≤ 200 Zeichen), isbn Pflicht – ISBN-10/13 mit gültiger Prüfziffer, priceCents 0 … 10 000 000, stock ≥ 0, description ≤ 5000.

**Order**
```json
{ "id": "o_…", "number": "BDA-2026-00001", "customerId": "k_…", "createdAt": "ISO",
  "status": "eingegangen" | "in Bearbeitung" | "versendet" | "zugestellt" | "storniert",
  "items": [{ "bookId": "", "title": "", "author": "", "priceCents": 0, "qty": 1 }],
  "customer": { "name": "", "email": "", "street": "", "zip": "", "city": "" },
  "shipping": "standard" | "express", "payment": "rechnung" | "vorkasse" | "paypal-demo",
  "subtotalCents": 0, "shippingCents": 0, "totalCents": 0, "estimatedDelivery": "JJJJ-MM-TT",
  "processingAt": null, "shippedAt": null, "deliveredAt": null, "cancelledAt": null }
```
Antworten enthalten zusätzlich `statusLabel` und `tracking: [{ status, label, at, done, current }]`.
Versand: standard 390 Cent, ab 5000 Cent Warenwert gratis; express immer 990 Cent.
Lieferdatum: standard 4, express 2 Werktage ab Bestellung; ab „versendet“ 2 bzw. 1 Werktag ab Versand.
Bestellung prüft Bestand serverseitig, zieht ihn ab, Preise kommen **vom Server**. Stornieren gibt den Bestand zurück (nicht mehr nach „zugestellt“).
E-Mail an den Kunden: Registrierung, Passwort zurücksetzen, Bestellbestätigung, jeder Statuswechsel.

## API (JSON, Fehler: `{ "error": "Text auf Deutsch", "fields": {feld: "Meldung"}? }`)
Rollen: **alle**, **kunde** (Kundensitzung), **autor** (Autorensitzung), **admin**. Auth: `Authorization: Bearer <token>`.

| Methode | Pfad | Rolle | Beschreibung |
|---|---|---|---|
| GET | `/api/books?q=&category=&minPrice=&maxPrice=&inStock=1&sort=relevance\|price-asc\|price-desc\|title\|newest&page=&pageSize=` | alle | `{ items, total, page, pageSize }` |
| GET | `/api/books/:id` | alle | Book oder 404 |
| GET | `/api/books/:id/bewertungen` | alle | `{ average, count, items:[{stars, comment, authorName, own, …}] }` |
| POST | `/api/books/:id/bewertungen` `{stars, comment}` | kunde | 201; zweite Bewertung ersetzt die erste |
| GET | `/api/categories` | alle | `[{ name, count }]` |
| POST | `/api/kunden/registrieren` `{name, email, password}` | alle | 201 `{ token, role:"kunde", customer }`; 409 bei doppelter E-Mail |
| POST | `/api/kunden/anmelden` `{email, password}` | alle | `{ token, role:"kunde", customer }` oder 401 |
| POST | `/api/kunden/passwort-vergessen` `{email}` | alle | immer 200; Mail mit Link `#/passwort-neu?token=…` |
| POST | `/api/kunden/passwort-neu` `{token, password}` | alle | 200; beendet alle Sitzungen des Kunden |
| GET/PUT | `/api/kunden/ich` | kunde | Konto lesen / Name + Adresse speichern |
| GET | `/api/kunden/ich/bestellungen` | kunde | eigene Bestellungen, neueste zuerst |
| GET | `/api/kunden/ich/bestellungen/:nummer` | kunde | eine eigene Bestellung mit Tracking |
| GET/POST | `/api/merkliste` (`{bookId}`) | kunde | Liste mit Buchdaten / hinzufügen (201, schon da → 200) |
| DELETE | `/api/merkliste/:bookId` | kunde | 204 |
| GET | `/api/postfach?email=` | alle | Demo-Postfach dieser Adresse |
| POST | `/api/orders` `{ items, customer:{name,street,zip,city}, shipping, payment, saveAddress? }` | kunde | 201 + Order; E-Mail kommt aus dem Konto; 409 bei zu wenig Bestand |
| GET | `/api/orders` | admin | alle Bestellungen |
| PATCH | `/api/orders/:id` `{ status }` | admin | Order; Mail an den Kunden |
| GET | `/api/stats` | admin | `{ books, stockTotal, orders, revenueCents, lowStock, openRequests }` |
| POST | `/api/autoren/registrieren` `{name, email, password, city?, website?, bio}` | alle | 201 `{ token, role:"autor", author }`; 409 bei doppelter E-Mail |
| POST | `/api/autoren/anmelden` `{email, password}` | alle | `{ token, role:"autor", author }` oder 401 |
| POST | `/api/autoren/wechseln` | alle | Sitzung der Demo-Autorin; 403, wenn abgeschaltet |
| GET/PUT | `/api/autoren/ich` | autor | Vorstellung lesen / speichern (Name wird in angenommene Bücher übernommen) |
| GET/POST | `/api/autoren/ich/anfragen` | autor | eigene Anfragen / neue Anfrage `{title, category, isbn?, description, sample?, message?, priceCents, copies}` |
| GET | `/api/autoren/ich/anfragen/:nummer` | autor | eine Anfrage mit `timeline` und ggf. `book` |
| POST | `/api/autoren/ich/anfragen/:nummer/zurueckziehen` | autor | nur solange offen, sonst 409 |
| GET | `/api/autoren`, `/api/autoren/:id` | alle | Autoren mit mindestens einem Buch im Shop (ohne E-Mail) |
| GET | `/api/anfragen` | admin | alle Anfragen mit Vorstellung des Autors |
| PATCH | `/api/anfragen/:id` `{status: "in Prüfung"\|"angenommen"\|"abgelehnt", note?, book?: {category, priceCents, stock, isbn}}` | admin | Annahme legt das Buch an; Ablehnung braucht `note`; Mail an den Autor |
| POST | `/api/auth/login` `{password}` | alle | Admin-Token oder 401 |
| POST | `/api/auth/wechseln` | alle | Admin-Token ohne Passwort; 403, wenn abgeschaltet |
| POST | `/api/auth/logout` | alle | 204 |
| GET | `/api/auth/me` | alle | `{ role: "gast"\|"kunde"\|"autor"\|"admin", kunde?, autor?, adminOhnePasswort }` |
| GET | `/api/info` | alle | `{ version, adminOhnePasswort, datenbank, speicher }` |
| POST | `/api/books`, PUT/DELETE `/api/books/:id`, POST `/api/uploads` | admin | Bücher pflegen, Cover hochladen |

Body-Limit 8 MB. Unbekannte `/api`-Pfade → 404 JSON. Statische Dateien: Pfad-Traversal verhindern; unbekannte Nicht-API-Pfade → `index.html`.

## Frontend
- Single-Page-App, Hash-Routen: `#/`, `#/suche?q=…&fach=…`, `#/fach/:name`, `#/buch/:id`, `#/warenkorb`, `#/kasse`, `#/bestellt/:nummer`,
  `#/anmelden`, `#/registrieren`, `#/passwort-vergessen`, `#/passwort-neu?token=`, `#/konto`, `#/konto/bestellungen`, `#/konto/bestellung/:nummer`, `#/merkliste`, `#/postfach`,
  `#/autor-werden`, `#/autor/anmelden`, `#/autor`, `#/autor/anfrage/neu`, `#/autor/anfrage/:nummer`, `#/autor/profil`, `#/autoren`, `#/autoren/:id`, `#/wer-wir-sind`,
  `#/login`, `#/admin`, `#/admin/buecher`, `#/admin/buch/neu`, `#/admin/buch/:id`, `#/admin/bestellungen`, `#/admin/anfragen`.
- Warenkorb im `localStorage` (`bda.cart`), Token/Rolle/Kunde in `sessionStorage` (`bda.token`, `bda.role`, `bda.kunde`).
- Kasse und Kontoseiten nur für angemeldete Kunden (sonst Weiterleitung zu `#/anmelden?weiter=…`); Autorenbereich nur für Autoren (sonst `#/autor/anmelden`).
- Nur Schwarz, Weiß, Grautöne. Schriften: *Inter* + *Cormorant Garamond*, mit System-Fallback.

## Tests
- `npm test` – alle Tests mit JSON-Dateien, zusätzlich SQL-Tests (Schema, Neustart) über SQLite.
- `npm run test:sql` – **alle** Tests über die SQL-Schicht (SQLite statt MySQL).
