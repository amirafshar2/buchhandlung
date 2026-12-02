# Product Backlog – Erweiterung „Autoren“

Online-Buchhandel „Bücher der besonderen Art“ · Ergänzung zu den User Storys 1–21

Bereiche der Tasks: **Design** (Aussehen und Bedienung), **Frontend** (Browser, `app/public/js`), **Backend** (Server, `app/server`), **DB** (MySQL-Tabellen), **Test** (Akzeptanzkriterien prüfen). Die Stunden sind grobe Schätzungen.

---

## User Story 22 – Als Autor ein Buch anfragen
*Als Autor/in möchte ich mich beim Shop vorstellen und anfragen können, ob mein Buch ins Sortiment aufgenommen wird, damit meine Bücher im Shop verkauft werden können.*

**Priorität:** mittel · **Story Points:** 8

### Akzeptanzkriterien
- Ich kann ein Autorenkonto mit Name, E-Mail, Passwort (mind. 8 Zeichen) und einer Vorstellung (mind. 30 Zeichen) anlegen; Wohnort und Webseite sind freiwillig.
- Eine E-Mail-Adresse kann nur einmal registriert werden.
- Nach der Anmeldung sehe ich einen eigenen Autorenbereich; Kunden und Gäste haben darauf keinen Zugriff.
- Ich kann eine Anfrage mit Titel, Fach, Beschreibung, Wunschpreis und Anzahl Exemplare absenden; Leseprobe, ISBN und Nachricht sind freiwillig.
- Fehlende oder ungültige Angaben werden direkt am Feld angezeigt, die Anfrage wird dann nicht gesendet.
- Nach dem Absenden bekomme ich eine Anfragenummer (z. B. ANF-2026-00001) und eine Bestätigungs-E-Mail.
- Unter „Meine Anfragen“ sehe ich alle meine Anfragen mit Datum und Status (eingereicht → in Prüfung → angenommen / abgelehnt).
- Ändert sich der Status, bekomme ich eine E-Mail und sehe die Nachricht des Shops.
- Solange noch nicht entschieden wurde, kann ich eine Anfrage zurückziehen.
- Ich kann meine Vorstellung jederzeit bearbeiten.

### Tasks

| Nr. | Bereich | Task | Std. |
|---|---|---|---|
| 22.1 | Design | Seite „Autor werden“: Ablauf in 4 Schritten + Formular mit Vorstellung | 1,5 |
| 22.2 | Design | Autorenbereich: Übersicht mit Kennzahlen, Statusleiste, Formular „Neue Anfrage“ | 1,5 |
| 22.3 | DB | Tabelle `authors` (E-Mail eindeutig, Passwort als Hash, Vorstellung) | 0,5 |
| 22.4 | DB | Tabelle `author_requests` (Nummer, Buchdaten, Status, Zeitstempel); Spalte `sessions.author_id` | 1 |
| 22.5 | Backend | Registrieren und Anmelden als Autor, neue Rolle „autor“, Willkommens-E-Mail | 2 |
| 22.6 | Backend | Anfrage anlegen: alle Felder prüfen, Nummer vergeben, Bestätigungs-E-Mail | 1,5 |
| 22.7 | Backend | Eigene Anfragen lesen, zurückziehen, Vorstellung bearbeiten | 1,5 |
| 22.8 | Frontend | Seiten „Autor werden“, Anmelden, „Meine Anfragen“, Anfrage-Detail, „Neue Anfrage“, Profil | 4 |
| 22.9 | Frontend | Konto-Menü für Autoren, Zugriffsschutz für den Autorenbereich | 1 |
| 22.10 | Test | Testfälle: Pflichtfelder, doppelte E-Mail, nur Autoren haben Zugriff, Status sichtbar, Zurückziehen | 1 |

**Summe:** 10 Tasks, rund 15,5 Stunden

---

## User Story 23 – Als Admin Autorenanfragen prüfen
*Als Admin möchte ich die Anfragen der Autoren sehen und annehmen oder ablehnen können, damit nur passende Bücher ins Sortiment kommen.*

**Priorität:** mittel · **Story Points:** 5

### Akzeptanzkriterien
- Im Admin-Bereich gibt es die Seite „Autorenanfragen“; nur der Admin kann sie öffnen.
- Ich sehe alle Anfragen mit Nummer, Datum, Autor/in, Titel, Wunschpreis und Status und kann nach Status filtern (Standard: offene Anfragen).
- In den Details sehe ich die Vorstellung des Autors, die Beschreibung, die Leseprobe und die Nachricht.
- Ich kann eine Anfrage „in Prüfung“ nehmen.
- Beim **Annehmen** lege ich Fach, Verkaufspreis, Bestand und ISBN fest; das Buch erscheint danach sofort im Shop.
- Beim **Ablehnen** muss ich eine kurze Begründung angeben.
- Annehmen und Ablehnen muss ich vorher bestätigen; danach kann die Anfrage nicht mehr geändert werden.
- Der Autor bekommt bei jeder Entscheidung automatisch eine E-Mail.
- Die Admin-Übersicht zeigt an, wie viele Anfragen noch offen sind.
- Angenommene Bücher zeigen auf der Buchseite „Über die Autorin / den Autor“; die E-Mail-Adresse des Autors bleibt privat.

### Tasks

| Nr. | Bereich | Task | Std. |
|---|---|---|---|
| 23.1 | Design | Admin-Seite „Autorenanfragen“: Filter, aufklappbare Details, Entscheidungsfeld | 1,5 |
| 23.2 | Design | Kasten „Über die Autorin / den Autor“ und Seite „Unsere Autoren“ | 1 |
| 23.3 | Backend | Alle Anfragen mit Vorstellung des Autors lesen (nur Admin) | 0,5 |
| 23.4 | Backend | Entscheiden: in Prüfung, annehmen (Buch anlegen), ablehnen mit Pflicht-Begründung; Entscheidung endgültig | 2 |
| 23.5 | Backend | E-Mail an den Autor bei jeder Entscheidung; Anzahl offener Anfragen in der Statistik | 0,5 |
| 23.6 | Backend | Öffentliche Autorenseiten (nur mit Buch im Shop, ohne E-Mail); Autor in den Buchdetails | 1 |
| 23.7 | Frontend | Seite „Autorenanfragen“ mit Rückfrage vor Annahme/Ablehnung; Hinweis in der Admin-Übersicht | 2 |
| 23.8 | Frontend | Autorenkasten auf der Buchseite, Seiten „Unsere Autoren“ und Autorenseite | 1 |
| 23.9 | Test | Testfälle: nur Admin, Begründung Pflicht, ISBN Pflicht, Buch erscheint im Shop, E-Mail kommt an | 1 |

**Summe:** 9 Tasks, rund 10,5 Stunden

---

## Übersicht

| Story | Titel | Priorität | Story Points | Tasks | Std. |
|---|---|---|---|---|---|
| 22 | Als Autor ein Buch anfragen | mittel | 8 | 10 | 15,5 |
| 23 | Als Admin Autorenanfragen prüfen | mittel | 5 | 9 | 10,5 |
| **Gesamt** | | | **13** | **19** | **26** |
