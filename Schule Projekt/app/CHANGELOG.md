# Änderungen – Bücher der besonderen Art

Die Versionsnummer steht an genau einer Stelle: `app/package.json`. Server, Footer, `/api/info`
und alle Startdateien (Windows `.cmd`) lesen sie von dort.

## 2.1.1 – 02.12.2026
Bug-Fixes zur Registrierung (Story 1), gleiche Regeln im Browser und auf dem Server
(`server/services/validation.js`, `public/js/format.js`):
- **Name:** Vor- und Nachname Pflicht, je mindestens 2 Buchstaben; nur Buchstaben (auch Umlaute/Akzente),
  Leerzeichen, Bindestrich und Apostroph – keine Ziffern oder sonstigen Sonderzeichen. Gilt auch für Autoren.
- **Passwort:** mindestens 8 Zeichen mit Groß- und Kleinbuchstabe, Ziffer und Sonderzeichen; die Meldung nennt,
  was noch fehlt. Gilt für Kunden, Autoren und „Passwort neu setzen“. Bestehende Konten können sich weiter anmelden.
- **E-Mail:** vor dem @ nur Buchstaben a–z, Ziffern und `. _ -` (z. B. `user%name@example.com` wird abgelehnt);
  keine Punkte am Anfang/Ende oder doppelt. Gilt auch für Bestellungen und Autoren.
- Neue Tests in `app/tests/registrierung.test.js`.

## 2.1.0 – 01.12.2026
- **Autorenkonten:** Autorinnen und Autoren stellen sich vor (`#/autor-werden`: Name, Ort, Webseite, Kurzbiografie)
  und reichen Bücher ein – mit Beschreibung, Leseprobe, Wunschpreis und Auflage.
- **Autorenbereich** (`#/autor`): eigene Anfragen mit Statusleiste (eingereicht → in Prüfung → angenommen/abgelehnt),
  neue Anfrage, Vorstellung bearbeiten (mit Vorschau), offene Anfragen zurückziehen. E-Mail bei jedem Schritt.
- **Admin → Autorenanfragen** (`#/admin/anfragen`): Vorstellung und Leseprobe lesen, „In Prüfung nehmen“,
  annehmen (Buch wird mit Preis, Bestand, Fach und ISBN sofort angelegt) oder mit Begründung ablehnen.
  Die Übersicht zeigt offene Anfragen an.
- Rollen jetzt **Gast, Kunde, Autor, Admin**. Ein-Klick-Wechsel „Zu Autor wechseln“ (Demo-Autorin Clara Wendt,
  autorin@demo.de / autorin123) – abschaltbar wie der Admin-Wechsel.
- Öffentlich: **Unsere Autoren** (`#/autoren`, `#/autoren/:id`); auf der Buchseite erscheint „Über die Autorin / den Autor“.
- Neue Seite **Wer wir sind** (`#/wer-wir-sind`): Familie Lehmann, sechs Personen, drei Generationen, Chronik seit 1979.
  Hinweise darauf auf Startseite, Kopf- und Fußzeile.
- Startdateien nur noch für Windows; die Mac-Dateien (`.command`) sind entfernt.
- Neue Startdatei **`Server-starten-nosql.cmd`** (Windows): startet den Shop ohne MySQL mit SQLite-Datei bzw. JSON-Dateien.
- Neue Tabellen `authors` und `author_requests`, Spalte `sessions.author_id` (wird in bestehenden Datenbanken automatisch ergänzt).

## 2.0.0 – 01.12.2026
- **MySQL-Datenbank** statt JSON-Dateien (Schema in `server/db/schema.sql`, Zugang in `data/config.json` → `datenbank`).
  Tabellen und Startbücher legt der Server selbst an. JSON-Betrieb bleibt mit `"typ": "json"` möglich.
- Neue npm-Abhängigkeit `mysql2`; die Startdateien für Mac und Windows installieren sie beim ersten Start.
- **Kundenkonto:** Registrieren, Anmelden, Passwort vergessen (Link per E-Mail), Adresse im Konto speichern.
- Bestellen nur noch mit Kundenkonto; Bestätigungs-E-Mail mit Bestellnummer.
- **Meine Bestellungen** mit Datum und Status; **Sendungsverfolgung** mit voraussichtlichem Lieferdatum,
  neuer Status „Zugestellt“, Seite aktualisiert sich selbst, Mail bei jedem Statuswechsel.
- **Bewertungen** (1–5 Sterne + Kommentar), Durchschnitt auf Buchseite und Karten.
- **Merkliste** im Kundenkonto.
- **Demo-Postfach** (`#/postfach`): alle E-Mails des Shops, da lokal kein Mailserver läuft.
- Anmeldungen stehen in der Datenbank (Tabelle `sessions`) und überstehen einen Neustart.

## 1.1.0 – 30.11.2026
- **Rollenwechsel ohne Passwort:** Im Konto-Menü oben rechts „Zu Admin wechseln“ bzw. „Zu Gast wechseln“ – ein Klick.
  Wer `#/admin` direkt aufruft, wird ohne Umweg Admin. Auf der Anmeldeseite gibt es zusätzlich „Ohne Passwort als Admin fortfahren“.
- Abschaltbar in `app/data/config.json` mit `"adminOhnePasswort": false`; dann gilt wieder nur der Passwort-Login.
- Neuer Endpunkt `POST /api/auth/wechseln` (403, wenn abgeschaltet) und `GET /api/info` (`{ version, adminOhnePasswort }`).
- Version sichtbar im Footer, in der Serverkonsole und in den Startdateien für Mac und Windows.

## 1.0.0 – 30.11.2026
- Erste Version: Shop mit Suche, Filtern, Warenkorb, Kasse, Admin-Bereich; JSON-Dateien statt Datenbank.
