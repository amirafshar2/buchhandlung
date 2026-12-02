# Bücher der besonderen Art – Dokumentation (Version 2.1.0)

Ein Online-Buchhandel als Schulprojekt. Er läuft lokal auf dem eigenen Rechner (Startdateien für Windows),
die Daten liegen in einer **MySQL-Datenbank**. Alle 21 User Storys sind umgesetzt.

## 1. Starten

**Einmalig vorbereiten**
1. **Node.js** (Version 20 oder neuer) installieren: https://nodejs.org
2. **MySQL** installieren und starten:
   - Mac: `brew install mysql`, danach `brew services start mysql`
   - Windows: „MySQL Installer“ von https://dev.mysql.com/downloads/ – der Dienst „MySQL80“ startet automatisch
3. Zugangsdaten in `app/data/config.json` eintragen (Standard: Benutzer `root`, kein Passwort):
   ```json
   "datenbank": { "typ": "mysql", "host": "127.0.0.1", "port": 3306,
                  "user": "root", "password": "", "database": "buecher_shop" }
   ```

**Shop öffnen (Windows):** Doppelklick auf **„Bücher der besonderen Art“** (`.cmd`).
Der Browser öffnet http://localhost:3456.
Auf dem Mac gibt es keine Startdateien: Dort im Ordner `app` mit `npm start` starten.
Wer den Server im Vordergrund sehen möchte, nimmt **„LocalHostStart“**.

Beim ersten Start installiert die Startdatei den MySQL-Treiber (`npm install`, braucht Internet).
Die Datenbank `buecher_shop`, alle Tabellen und 24 Startbücher legt der Shop selbst an.
Läuft MySQL nicht, erscheint eine Meldung mit dem passenden Hinweis.

**Ohne MySQL (nur Windows):** Doppelklick auf **„Server-starten-nosql“**. Der Shop startet mit allen
Funktionen und Inhalten, die Daten liegen in der Datei `app/data/test.sqlite` (in Node.js eingebaut).
Es braucht weder MySQL noch `npm install` oder Internet, nur Node.js 22.13 oder neuer.
Bei älterem Node.js speichert der Shop stattdessen in JSON-Dateien in `app/data`.
Beenden: das Server-Fenster schließen.

## 2. Was wurde umgesetzt?

| Nr. | User Story | Wo im Shop | So ist es gelöst |
|---|---|---|---|
| 1 | Registrieren | Konto-Menü → „Konto anlegen“ | Pflichtfelder Vor- und Nachname (nur Buchstaben, Leerzeichen, - und ', je mind. 2 Buchstaben), E-Mail (vor dem @ nur a–z, 0–9, . _ -), Passwort (mind. 8 Zeichen mit Groß-/Kleinbuchstabe, Ziffer, Sonderzeichen; zweimal); E-Mail nur einmal (auch in der DB eindeutig) |
| 2 | Anmelden | Konto-Menü → „Anmelden“ | E-Mail + Passwort; Fehlermeldung bei falschen Daten; danach Weiterleitung zur gewünschten Seite |
| 3 | Passwort zurücksetzen | Anmeldeseite → „Passwort vergessen?“ | E-Mail mit Link (1 Stunde gültig, nur einmal benutzbar); neues Passwort wird gespeichert |
| 4 | Bücher suchen | Suchfeld oben | Suche nach Titel (auch Autor, ISBN, Beschreibung); beste Treffer zuerst |
| 5 | Nach Autoren suchen | Suchfeld oben / Autorname auf der Buchseite | Passende Bücher werden angezeigt, sonst „Nichts gefunden“ |
| 6 | Nach Kategorien filtern | Fächerleiste, Filter links | Fach wählen, Liste aktualisiert sich, Filter per „×“ entfernen |
| 7 | Nach Preis sortieren | „Sortieren“ über der Liste | Preis aufsteigend und absteigend |
| 8 | Buchdetails | Klick auf ein Buch | Titel, Autor, Preis, Beschreibung (plus ISBN, Fach) |
| 9 | Verfügbarkeit | Buchseite und Karten | „Sofort lieferbar“, „Nur noch X“, „Ausverkauft“ (Knopf gesperrt) |
| 10 | In den Warenkorb | Knopf „In den Warenkorb“ | Buch erscheint im Warenkorb, Zähler oben aktualisiert sich |
| 11 | Menge ändern | Warenkorb | Plus/Minus, Gesamtpreis wird neu berechnet |
| 12 | Aus dem Warenkorb entfernen | Warenkorb → „Entfernen“ | Artikel verschwindet, Preis wird neu berechnet |
| 13 | Lieferadresse | Kasse, Schritt 1, und „Mein Konto“ | Pflichtfelder werden geprüft; Adresse wird im Konto gespeichert und beim nächsten Mal vorausgefüllt |
| 14 | Zahlungsart | Kasse, Schritt 3 | Rechnung, Vorkasse, PayPal (Demo); Auswahl wird mit der Bestellung gespeichert |
| 15 | Bestellung abschließen | Kasse, Schritt 4 | Übersicht, „Jetzt kaufen“, Bestellnummer z. B. `BDA-2026-00001` |
| 16 | Bestellbestätigung | nach dem Kauf | Bestätigungsseite mit Nummer + Bestätigungs-E-Mail |
| 17 | Bestellhistorie | Konto-Menü → „Meine Bestellungen“ | Alle eigenen Bestellungen mit Datum und Status |
| 18 | Bücher bewerten | Buchseite → „Bewertungen“ | 1–5 Sterne + Kommentar; wird gespeichert und angezeigt |
| 19 | Rezensionen lesen | Buchseite → „Bewertungen“ | Alle Bewertungen mit Kommentar, Durchschnitt auch auf den Karten |
| 20 | Merkliste | Buchseite → „Merken“, Konto-Menü → „Merkliste“ | Im Kundenkonto gespeichert, bleibt auch nach Abmelden erhalten |
| 21 | Bestellstatus verfolgen | „Meine Bestellungen“ → Bestellnummer | Statusleiste (eingegangen → in Bearbeitung → versendet → zugestellt), voraussichtliches Lieferdatum, Seite aktualisiert sich selbst |

### Zusätzlich (Version 2.1.0): Autoren und „Wer wir sind“

| Was | Wo im Shop | So ist es gelöst |
|---|---|---|
| Autor stellt sich vor | Fußzeile / Startseite → „Autor werden“ | Autorenkonto mit Name, Wohnort, Webseite und Kurzbiografie |
| Buch einreichen | Autorenbereich → „Neue Anfrage“ | Titel, Fach, Beschreibung, Leseprobe, Wunschpreis, Exemplare, ISBN (freiwillig), Nachricht |
| Anfragen verfolgen | Autorenbereich → „Meine Anfragen“ | Statusleiste eingereicht → in Prüfung → angenommen/abgelehnt, Nachricht vom Shop, E-Mail bei jedem Schritt; offene Anfragen zurückziehen |
| Admin prüft | Verwaltung → „Autorenanfragen“ | Vorstellung + Leseprobe lesen, „In Prüfung nehmen“, annehmen (Buch wird mit Preis, Bestand, Fach, ISBN sofort angelegt) oder mit Begründung ablehnen |
| Autoren im Shop | „Unsere Autoren“, Buchseite | Autoren mit angenommenen Büchern werden vorgestellt; Buchseite zeigt „Über die Autorin / den Autor“ |
| Wer wir sind | Kopfzeile, Fußzeile, Startseite | Familie Lehmann: sechs Personen, drei Generationen, Chronik seit 1979 |

**Vier Rollen:** Gast, Kunde, Autor, Admin. Im Konto-Menü oben rechts geht der Wechsel mit einem Klick:
„Zu Autor wechseln“ meldet die Demo-Autorin **Clara Wendt** an (autorin@demo.de / autorin123), „Zu Admin wechseln“ den Admin.

**Zum Thema E-Mail:** Ein lokaler Schul-Shop hat keinen Mailserver. Alle E-Mails (Willkommen,
Passwort zurücksetzen, Bestellbestätigung, Statusänderungen) werden in der Datenbank gespeichert
und sind im **Demo-Postfach** (Fußzeile → „Demo-Postfach“) lesbar – mit anklickbarem Link.

## 3. Vorführen in 10 Minuten
1. Konto anlegen → Buch suchen → „Merken“ und bewerten.
2. In den Warenkorb → Kasse → Adresse, Versand, Zahlung → „Jetzt kaufen“.
3. „E-Mail ansehen“ → Bestätigung im Demo-Postfach.
4. Konto-Menü → „Abmelden“ → „Zu Admin wechseln“ → Bestellungen → Status auf „Versendet“ setzen.
5. Wieder als Kunde anmelden → „Meine Bestellungen“ → Sendungsverfolgung zeigt „Versendet“ und das neue Lieferdatum.
6. „Passwort vergessen?“ ausprobieren → Link im Demo-Postfach anklicken → neues Passwort festlegen.
7. Konto-Menü → „Zu Autor wechseln“ → „Neue Anfrage“ → Buch einreichen.
8. „Zu Admin wechseln“ → „Autorenanfragen“ → aufklappen → ISBN eintragen → „Annehmen“.
9. Buch im Shop öffnen → „Über die Autorin / den Autor“; Autorin sieht „Angenommen“ im Autorenbereich.
10. Fußzeile → „Wer wir sind“ → die Familie hinter dem Shop.

## 4. Die Datenbank

Das Schema steht in `app/server/db/schema.sql` (MySQL 8). Tabellen:

| Tabelle | Inhalt |
|---|---|
| `books` | Bücher |
| `customers` | Kundenkonten (Passwort nur als Hash) |
| `orders` / `order_items` | Bestellungen und ihre Positionen |
| `reviews` | Bewertungen |
| `wishlist` | Merklisten |
| `authors` | Autorenkonten mit Vorstellung |
| `author_requests` | Anfragen der Autoren (Status, Leseprobe, angenommenes Buch) |
| `sessions` | Anmeldungen (Kunde, Autor, Admin) |
| `password_resets` | Links zum Zurücksetzen des Passworts |
| `mails` | versendete E-Mails (Demo-Postfach) |
| `meta` | Verwaltung (z. B. Startdaten eingespielt) |

Fremdschlüssel sorgen dafür, dass z. B. beim Löschen eines Buchs auch dessen Bewertungen und
Merklisten-Einträge verschwinden. Ansehen lässt sich alles z. B. mit MySQL Workbench.

## 5. Technik in Kürze
- **Server:** Node.js ohne Framework (`app/server`), Aufbau: Routen → Services → Repositories → MySQL.
- **Oberfläche:** HTML, CSS und JavaScript ohne Framework (`app/public`).
- **Sicherheit:** Passwörter mit scrypt gehasht, Preise und Bestand prüft immer der Server,
  Anmelde-Tokens nur als Hash in der Datenbank.
- **Verwaltung:** Konto-Menü → „Zu Admin wechseln“ (Bücher, Bestand, Bestellungen, Status).
- **Ohne MySQL:** In `config.json` `"typ": "json"` setzen – dann speichert der Shop in JSON-Dateien.
- **Tests:** im Ordner `app` `npm test` (114 Tests) und `npm run test:sql` (gleiche Tests über die SQL-Schicht).

Weitere Details: `app/ARCHITEKTUR.md` (API, Datenmodell), `app/CHANGELOG.md` (Änderungen).
