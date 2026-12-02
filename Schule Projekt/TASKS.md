# Tasks zu den User Storys – Online-Buchhandel „Bücher der besonderen Art“

Jede User Story ist in Tasks zerlegt, sortiert nach Bereich:

- **Design** – Aussehen und Bedienung der Seite (Layout, Texte, Zustände)
- **Frontend** – Programmierung im Browser (`app/public/js`)
- **Backend** – Server-Logik und Schnittstelle (`app/server`)
- **DB** – MySQL-Tabellen (`app/server/db/schema.sql`)
- **Test** – Prüfen, ob die Akzeptanzkriterien erfüllt sind

Die Stunden sind grobe Schätzungen. Alle Tasks sind erledigt (✅).

---

## 0. Übergreifende Tasks (Grundlage für alle Storys)

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 0.1 | Design | Farbkonzept (Schwarz/Weiß/Grau), Schriften, Logo und Grundlayout (Kopfzeile, Fußzeile) festlegen | 3 | ✅ |
| 0.2 | Design | Wiederverwendbare Bausteine gestalten: Knöpfe, Eingabefelder, Fehlermeldungen, Hinweise, Ladeanzeige | 2 | ✅ |
| 0.3 | DB | MySQL-Datenbank `buecher_shop` und Tabelle `books` anlegen, 24 Startbücher einspielen | 2 | ✅ |
| 0.4 | Backend | Node.js-Server mit Router aufsetzen, Aufbau Routen → Services → Repositories | 3 | ✅ |
| 0.5 | Backend | Datenbankanbindung über `mysql2`, verständliche Meldung, wenn MySQL nicht läuft | 2 | ✅ |
| 0.6 | Frontend | Single-Page-App mit Hash-Router, API-Client, Konto-Menü | 3 | ✅ |
| 0.7 | Backend | Startdateien für Mac (`.command`) und Windows (`.cmd`) | 1 | ✅ |
| 0.8 | Test | Automatische Tests einrichten (`npm test`, `npm run test:sql`) | 2 | ✅ |

---

## Story 1 – Registrieren
*Als Kunde möchte ich mich registrieren können, damit ich Bücher bestellen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 1.1 | Design | Registrierungsformular entwerfen: Name, E-Mail, Passwort, Passwort wiederholen | 1 | ✅ |
| 1.2 | Design | Fehlermeldungen unter den Feldern und Erfolgsmeldung gestalten | 0,5 | ✅ |
| 1.3 | DB | Tabelle `customers` anlegen, E-Mail als eindeutiger Schlüssel (`UNIQUE`) | 1 | ✅ |
| 1.4 | Backend | Endpunkt `POST /api/kunden/registrieren`: Pflichtfelder prüfen, Passwort mit scrypt hashen | 2 | ✅ |
| 1.5 | Backend | Doppelte E-Mail erkennen (auch in anderer Groß-/Kleinschreibung) → Fehler 409 | 0,5 | ✅ |
| 1.6 | Frontend | Seite `#/registrieren` mit Prüfung im Browser und Anmeldung direkt nach der Registrierung | 1,5 | ✅ |
| 1.7 | Test | Testfälle: leere Pflichtfelder, doppelte E-Mail, Konto wird erstellt | 1 | ✅ |

## Story 2 – Anmelden
*Als Kunde möchte ich mich anmelden können, damit ich auf mein Konto zugreifen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 2.1 | Design | Anmeldeseite entwerfen (E-Mail, Passwort, Passwort anzeigen, Link zur Registrierung) | 1 | ✅ |
| 2.2 | Design | Konto-Menü oben rechts: Gast / angemeldeter Kunde / Admin | 1 | ✅ |
| 2.3 | DB | Tabelle `sessions` für Anmeldungen anlegen (nur Hash des Tokens, Ablaufzeit) | 1 | ✅ |
| 2.4 | Backend | Endpunkt `POST /api/kunden/anmelden`, Passwort prüfen, Sitzung anlegen | 1,5 | ✅ |
| 2.5 | Backend | Gleiche Fehlermeldung bei unbekannter E-Mail und falschem Passwort; Abmelden | 0,5 | ✅ |
| 2.6 | Frontend | Seite `#/anmelden`, nach dem Login zurück zur vorherigen Seite (z. B. Kasse) | 1,5 | ✅ |
| 2.7 | Test | Testfälle: richtiger Login, falsche Daten, Weiterleitung, Abmelden | 1 | ✅ |

## Story 3 – Passwort zurücksetzen
*Als Kunde möchte ich mein Passwort zurücksetzen können, damit ich bei Passwortverlust wieder Zugriff auf mein Konto erhalte.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 3.1 | Design | Link „Passwort vergessen?“ auf der Anmeldeseite | 0,25 | ✅ |
| 3.2 | Design | Seiten „Passwort vergessen“ und „Neues Passwort“ sowie Text der E-Mail entwerfen | 1 | ✅ |
| 3.3 | DB | Tabellen `password_resets` (Link 1 Stunde gültig, nur einmal nutzbar) und `mails` | 1 | ✅ |
| 3.4 | Backend | `POST /api/kunden/passwort-vergessen`: Link erzeugen und E-Mail versenden | 1,5 | ✅ |
| 3.5 | Backend | `POST /api/kunden/passwort-neu`: neues Passwort speichern, alte Anmeldungen beenden | 1 | ✅ |
| 3.6 | Frontend | Demo-Postfach `#/postfach`, in dem die E-Mail mit anklickbarem Link erscheint | 1,5 | ✅ |
| 3.7 | Test | Testfälle: Mail kommt an, neues Passwort gilt, alter Link funktioniert nicht mehr | 1 | ✅ |

## Story 4 – Bücher suchen
*Als Kunde möchte ich Bücher suchen können, damit ich gewünschte Titel schnell finde.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 4.1 | Design | Großes Suchfeld in der Kopfzeile, Ergebnisseite mit Trefferanzahl | 1 | ✅ |
| 4.2 | Backend | `GET /api/books?q=…`: Suche in Titel (und Autor, ISBN, Beschreibung), Umlaute gleichsetzen (ö = oe) | 2 | ✅ |
| 4.3 | Backend | Relevanz: Titeltreffer zuerst | 0,5 | ✅ |
| 4.4 | Frontend | Suchseite `#/suche` mit Ergebnisraster | 1,5 | ✅ |
| 4.5 | Test | Testfälle: Titelsuche, Umlaute, mehrere Suchwörter | 0,5 | ✅ |

## Story 5 – Nach Autoren suchen
*Als Kunde möchte ich nach Autoren suchen können, damit ich Bücher eines bestimmten Autors finde.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 5.1 | Design | Hinweistext im Suchfeld „Titel, Autor, ISBN …“; Autorname auf der Buchseite als Link | 0,5 | ✅ |
| 5.2 | Design | Leerer Zustand „Nichts gefunden“ mit Tipp | 0,5 | ✅ |
| 5.3 | Backend | Autor in die Suche einbeziehen | 0,5 | ✅ |
| 5.4 | Frontend | Meldung „Keine Treffer“ anzeigen | 0,5 | ✅ |
| 5.5 | Test | Testfälle: Autorsuche mit Treffern und ohne Treffer | 0,5 | ✅ |

## Story 6 – Nach Kategorien filtern
*Als Kunde möchte ich Bücher nach Kategorien filtern können, damit ich passende Literatur finde.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 6.1 | Design | Fächerleiste unter der Kopfzeile und Filterspalte links; Filter-Chips mit „×“ | 1,5 | ✅ |
| 6.2 | Backend | `GET /api/categories` (Fächer mit Anzahl) und Filter `category` in `/api/books` | 1 | ✅ |
| 6.3 | Frontend | Auswahl aktualisiert die Liste sofort, Filter einzeln oder alle entfernen | 1,5 | ✅ |
| 6.4 | Test | Testfälle: Filter wählen, Sonderzeichen im Fachnamen („Kunst & Design“), Filter entfernen | 0,5 | ✅ |

## Story 7 – Nach Preis sortieren
*Als Kunde möchte ich Bücher nach Preis sortieren können, damit ich günstige Angebote schneller finde.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 7.1 | Design | Auswahlfeld „Sortieren“ über der Ergebnisliste | 0,25 | ✅ |
| 7.2 | Backend | Sortierungen `price-asc` und `price-desc` | 0,5 | ✅ |
| 7.3 | Frontend | Sortierung anwenden, Auswahl bleibt in der Adresse erhalten | 0,5 | ✅ |
| 7.4 | Test | Testfälle: aufsteigend, absteigend, Reihenfolge stimmt | 0,5 | ✅ |

## Story 8 – Buchdetails ansehen
*Als Kunde möchte ich die Details eines Buches ansehen können, damit ich eine Kaufentscheidung treffen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 8.1 | Design | Produktseite: großes Cover, Titel, Autor, Preis, Beschreibung, ISBN, Fach | 2 | ✅ |
| 8.2 | Design | Ersatzcover für Bücher ohne Bild | 1 | ✅ |
| 8.3 | Backend | `GET /api/books/:id`, 404 bei unbekanntem Buch | 0,5 | ✅ |
| 8.4 | Frontend | Seite `#/buch/:id` mit „Weitere Bücher aus diesem Fach“ | 1,5 | ✅ |
| 8.5 | Test | Testfälle: alle Pflichtangaben sichtbar, unbekanntes Buch | 0,5 | ✅ |

## Story 9 – Verfügbarkeit sehen
*Als Kunde möchte ich die Verfügbarkeit eines Buches sehen können, damit ich weiß, ob es lieferbar ist.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 9.1 | Design | Anzeigen „Sofort lieferbar“, „Nur noch X verfügbar“, „Ausverkauft“ | 0,5 | ✅ |
| 9.2 | DB | Spalte `stock` (Bestand) in `books` | 0,25 | ✅ |
| 9.3 | Frontend | Lagerstatus auf Karten und Produktseite; Kaufknopf bei „Ausverkauft“ gesperrt | 1 | ✅ |
| 9.4 | Backend | Filter „nur lieferbare Bücher“ (`inStock=1`) | 0,25 | ✅ |
| 9.5 | Test | Testfälle: vorrätig, wenig Bestand, ausverkauft | 0,5 | ✅ |

## Story 10 – In den Warenkorb legen
*Als Kunde möchte ich Bücher in den Warenkorb legen können, damit ich mehrere Bücher gemeinsam kaufen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 10.1 | Design | Knopf „In den Warenkorb“, Warenkorb-Symbol mit Zähler, kurze Bestätigungsmeldung | 1 | ✅ |
| 10.2 | Frontend | Warenkorb im Browser speichern (`localStorage`), nicht mehr als vorrätig | 1,5 | ✅ |
| 10.3 | Frontend | Zähler in der Kopfzeile sofort aktualisieren | 0,5 | ✅ |
| 10.4 | Test | Testfälle: Buch erscheint im Warenkorb, Anzahl stimmt | 0,5 | ✅ |

## Story 11 – Menge ändern
*Als Kunde möchte ich die Menge eines Buches im Warenkorb ändern können, damit ich mehrere Exemplare bestellen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 11.1 | Design | Mengenfeld mit Plus- und Minus-Knopf | 0,5 | ✅ |
| 11.2 | Frontend | Menge erhöhen/verringern (bis zum Bestand), Zwischensumme und Versandkosten neu berechnen | 1,5 | ✅ |
| 11.3 | Test | Testfälle: erhöhen, verringern, Gesamtpreis stimmt | 0,5 | ✅ |

## Story 12 – Aus dem Warenkorb entfernen
*Als Kunde möchte ich Bücher aus dem Warenkorb entfernen können, damit ich meine Bestellung anpassen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 12.1 | Design | „Entfernen“-Knopf je Artikel, Hinweis bei leerem Warenkorb | 0,5 | ✅ |
| 12.2 | Frontend | Artikel entfernen und Preis neu berechnen | 0,5 | ✅ |
| 12.3 | Test | Testfälle: Artikel verschwindet, Preis neu berechnet | 0,25 | ✅ |

## Story 13 – Lieferadresse angeben
*Als Kunde möchte ich eine Lieferadresse angeben können, damit die Bestellung zugestellt werden kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 13.1 | Design | Schritt „Lieferadresse“ in der Kasse; Seite „Mein Konto“ mit Adressformular | 1,5 | ✅ |
| 13.2 | DB | Adressspalten in `customers` und in `orders` | 0,5 | ✅ |
| 13.3 | Backend | Pflichtfelder und Postleitzahl (4–5 Ziffern) prüfen; `PUT /api/kunden/ich` speichert die Adresse | 1 | ✅ |
| 13.4 | Frontend | Adresse aus dem Konto vorausfüllen, Häkchen „Adresse in meinem Konto speichern“ | 1 | ✅ |
| 13.5 | Test | Testfälle: fehlende Felder, falsche PLZ, Adresse ist gespeichert | 0,5 | ✅ |

## Story 14 – Zahlungsart auswählen
*Als Kunde möchte ich eine Zahlungsart auswählen können, damit ich meinen Einkauf bezahlen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 14.1 | Design | Auswahlkarten: Rechnung, Vorkasse, PayPal (Demo), Hinweis „keine echte Zahlung“ | 1 | ✅ |
| 14.2 | DB | Spalte `payment` in `orders` | 0,25 | ✅ |
| 14.3 | Backend | Nur erlaubte Zahlungsarten annehmen | 0,25 | ✅ |
| 14.4 | Frontend | Schritt „Zahlung“ in der Kasse, eine Methode ist immer gewählt | 0,5 | ✅ |
| 14.5 | Test | Testfälle: Auswahl wird gespeichert, unbekannte Zahlungsart abgelehnt | 0,25 | ✅ |

## Story 15 – Bestellung abschließen
*Als Kunde möchte ich meine Bestellung abschließen können, damit die Bücher versendet werden.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 15.1 | Design | Kasse in vier Schritten mit Fortschrittsanzeige und Bestellübersicht rechts | 2 | ✅ |
| 15.2 | DB | Tabellen `orders` und `order_items` mit eindeutiger Bestellnummer | 1 | ✅ |
| 15.3 | Backend | `POST /api/orders`: nur mit Kundenkonto, Preise vom Server, Bestand prüfen und abziehen | 2,5 | ✅ |
| 15.4 | Backend | Bestellnummer `BDA-JJJJ-00001` erzeugen | 0,5 | ✅ |
| 15.5 | Frontend | Schritt „Prüfen & bestellen“, Fehler bei zu wenig Bestand verständlich anzeigen | 1,5 | ✅ |
| 15.6 | Test | Testfälle: Bestellung anlegen, Bestand sinkt, gleichzeitige Bestellungen, kein Konto → abgelehnt | 1,5 | ✅ |

## Story 16 – Bestellbestätigung erhalten
*Als Kunde möchte ich eine Bestellbestätigung erhalten, damit ich den erfolgreichen Kauf nachvollziehen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 16.1 | Design | Bestätigungsseite mit großer Bestellnummer und Zusammenfassung; Text der Bestätigungs-E-Mail | 1 | ✅ |
| 16.2 | Backend | Bestätigungs-E-Mail mit Bestellnummer, Artikeln, Summe und Lieferadresse versenden | 1 | ✅ |
| 16.3 | Frontend | Seite `#/bestellt/:nummer` mit Knöpfen „Bestellung verfolgen“ und „E-Mail ansehen“ | 0,5 | ✅ |
| 16.4 | Test | Testfälle: Seite erscheint, Mail enthält die Bestellnummer | 0,5 | ✅ |

## Story 17 – Bestellhistorie einsehen
*Als Kunde möchte ich meine Bestellhistorie einsehen können, damit ich frühere Bestellungen nachvollziehen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 17.1 | Design | Tabelle „Meine Bestellungen“: Nummer, Datum, Artikel, Summe, Status, Lieferung | 1 | ✅ |
| 17.2 | DB | Spalte `customer_id` in `orders` (Fremdschlüssel auf `customers`) | 0,25 | ✅ |
| 17.3 | Backend | `GET /api/kunden/ich/bestellungen`: nur eigene Bestellungen, neueste zuerst | 1 | ✅ |
| 17.4 | Frontend | Seite `#/konto/bestellungen` | 1 | ✅ |
| 17.5 | Test | Testfälle: eigene Bestellungen sichtbar, fremde nicht | 0,5 | ✅ |

## Story 18 – Bücher bewerten
*Als Kunde möchte ich Bücher bewerten können, damit ich meine Erfahrungen teilen kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 18.1 | Design | Sternauswahl (1–5) und Kommentarfeld auf der Buchseite | 1 | ✅ |
| 18.2 | DB | Tabelle `reviews`, je Kunde und Buch nur eine Bewertung | 0,5 | ✅ |
| 18.3 | Backend | `POST /api/books/:id/bewertungen`: Sterne prüfen; eine zweite Bewertung ersetzt die erste | 1 | ✅ |
| 18.4 | Frontend | Formular nur für angemeldete Kunden, eigene Bewertung änderbar | 1 | ✅ |
| 18.5 | Test | Testfälle: speichern, ungültige Sterne, ohne Anmeldung abgelehnt | 0,5 | ✅ |

## Story 19 – Rezensionen lesen
*Als Kunde möchte ich Rezensionen anderer Kunden lesen können, damit ich meine Kaufentscheidung verbessern kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 19.1 | Design | Bereich „Bewertungen“: Durchschnitt groß, Liste mit Name, Datum, Sternen, Kommentar | 1 | ✅ |
| 19.2 | Backend | `GET /api/books/:id/bewertungen` mit Durchschnitt und Anzahl; Durchschnitt auch in den Buchlisten | 1 | ✅ |
| 19.3 | Frontend | Sterne und Durchschnitt auf Produktseite und Buchkarten | 1 | ✅ |
| 19.4 | Test | Testfälle: Durchschnitt stimmt, Kommentare lesbar | 0,5 | ✅ |

## Story 20 – Merkliste nutzen
*Als Kunde möchte ich eine Merkliste nutzen können, damit ich interessante Bücher für später speichern kann.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 20.1 | Design | Knopf „Merken“ / „Auf der Merkliste“ mit Herz; Seite „Merkliste“ | 1 | ✅ |
| 20.2 | DB | Tabelle `wishlist` (je Kunde und Buch ein Eintrag) | 0,5 | ✅ |
| 20.3 | Backend | `GET`/`POST /api/merkliste` und `DELETE /api/merkliste/:bookId` | 1 | ✅ |
| 20.4 | Frontend | Merken auf der Buchseite; Seite `#/merkliste` mit „In den Warenkorb“ und „Entfernen“ | 1,5 | ✅ |
| 20.5 | Test | Testfälle: hinzufügen, nach neuer Anmeldung noch da, entfernen, gelöschtes Buch | 0,5 | ✅ |

## Story 21 – Bestellstatus verfolgen
*Als Kunde möchte ich den Status meiner Bestellung verfolgen können, damit ich weiß, wann meine Lieferung ankommt.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| 21.1 | Design | Statusleiste: Eingegangen → In Bearbeitung → Versendet → Zugestellt; Lieferdatum groß | 1,5 | ✅ |
| 21.2 | DB | Spalten `estimated_delivery` und Zeitstempel je Status in `orders` | 0,5 | ✅ |
| 21.3 | Backend | Lieferdatum berechnen (Standard 4, Express 2 Werktage); neu berechnen bei „versendet“ | 1 | ✅ |
| 21.4 | Backend | Admin ändert den Status → E-Mail an den Kunden | 1 | ✅ |
| 21.5 | Frontend | Seite `#/konto/bestellung/:nummer`, die sich alle 15 Sekunden selbst aktualisiert | 1,5 | ✅ |
| 21.6 | Frontend | Admin: neuer Status „Zugestellt“ in der Bestellverwaltung | 0,5 | ✅ |
| 21.7 | Test | Testfälle: Status ändert sich, Lieferdatum sichtbar, Mail kommt an | 0,5 | ✅ |

## Erweiterung 2.1.0 – Autoren und „Wer wir sind“
Zusätzliche Storys, die über die 21 User Storys hinausgehen.

### Story A1 – Autor stellt sich vor
*Als Autor möchte ich mich beim Shop vorstellen können, damit der Shop weiß, wer ich bin und was ich schreibe.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| A1.1 | Design | Seite „Autor werden“: links „So funktioniert's“ in 4 Schritten, rechts Formular mit Vorstellung | 1,5 | ✅ |
| A1.2 | DB | Tabelle `authors` (E-Mail eindeutig, Passwort als Hash, Ort, Webseite, Biografie); `sessions.author_id` | 1 | ✅ |
| A1.3 | Backend | `POST /api/autoren/registrieren` und `/anmelden`, neue Rolle „autor“, Willkommensmail | 2 | ✅ |
| A1.4 | Backend | Vorstellung bearbeiten (`PUT /api/autoren/ich`); Namensänderung in angenommene Bücher übernehmen | 1 | ✅ |
| A1.5 | Frontend | Seiten `#/autor-werden`, `#/autor/anmelden`, `#/autor/profil` mit Live-Vorschau | 2 | ✅ |
| A1.6 | Frontend | Konto-Menü für Autoren; Ein-Klick-Wechsel „Zu Autor wechseln“ (Demo-Autorin) | 1 | ✅ |
| A1.7 | Test | Testfälle: Pflichtfelder, doppelte E-Mail, Anmelden, Profil ändern | 0,5 | ✅ |

### Story A2 – Buch einreichen
*Als Autor möchte ich eine Anfrage stellen können, ob der Shop mein Buch annimmt.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| A2.1 | Design | Formular: Titel, Fach, Wunschpreis, Exemplare, ISBN (freiwillig), Beschreibung, Leseprobe, Nachricht | 1 | ✅ |
| A2.2 | DB | Tabelle `author_requests` mit Nummer `ANF-JJJJ-00001`, Status, Zeitstempeln, `book_id` | 1 | ✅ |
| A2.3 | Backend | `POST /api/autoren/ich/anfragen` mit Prüfung aller Felder, Eingangsbestätigung per Mail | 1,5 | ✅ |
| A2.4 | Frontend | Seite `#/autor/anfrage/neu`, Fehler am Feld, danach Weiterleitung zur Anfrage | 1,5 | ✅ |
| A2.5 | Test | Testfälle: nur mit Autorenkonto, Pflichtfelder, Nummer und Mail | 0,5 | ✅ |

### Story A3 – Anfragen verfolgen
*Als Autor möchte ich sehen, was aus meinen Anfragen geworden ist.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| A3.1 | Design | Übersicht mit Kennzahlen und Tabelle; Statusleiste eingereicht → in Prüfung → angenommen/abgelehnt | 1 | ✅ |
| A3.2 | Backend | Eigene Anfragen lesen, fremde nicht (404); offene Anfragen zurückziehen | 1 | ✅ |
| A3.3 | Frontend | Seiten `#/autor` und `#/autor/anfrage/:nummer` mit Nachricht vom Shop und Link zum Buch | 1,5 | ✅ |
| A3.4 | Test | Testfälle: Status sichtbar, Zurückziehen nur solange offen | 0,5 | ✅ |

### Story A4 – Admin prüft Anfragen
*Als Admin möchte ich Anfragen von Autoren sehen und genehmigen oder ablehnen können.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| A4.1 | Design | Admin-Seite „Autorenanfragen“: Filter, aufklappbare Details mit Vorstellung, Leseprobe und Entscheidungsfeld | 1,5 | ✅ |
| A4.2 | Backend | `GET /api/anfragen`, `PATCH /api/anfragen/:id`: in Prüfung, annehmen (Buch anlegen), ablehnen mit Begründung | 2 | ✅ |
| A4.3 | Backend | Mail an den Autor bei jeder Entscheidung; offene Anfragen in `/api/stats` | 0,5 | ✅ |
| A4.4 | Frontend | Seite `#/admin/anfragen` mit Rückfrage vor Annahme/Ablehnung; Hinweis in der Admin-Übersicht | 2 | ✅ |
| A4.5 | Test | Testfälle: nur Admin, Begründung Pflicht, ISBN Pflicht, Buch erscheint im Shop, Entscheidung endgültig | 1 | ✅ |

### Story A5 – Autoren im Shop
*Als Kunde möchte ich mehr über die Autoren erfahren, deren Bücher der Shop aufgenommen hat.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| A5.1 | Design | Seite „Unsere Autoren“ mit Kacheln; Autorenseite; Kasten „Über die Autorin / den Autor“ | 1 | ✅ |
| A5.2 | Backend | `GET /api/autoren`, `/api/autoren/:id` (nur mit Buch im Shop, ohne E-Mail); `authorProfile` in den Buchdetails | 1 | ✅ |
| A5.3 | Frontend | Seiten `#/autoren`, `#/autoren/:id`; Kasten auf der Buchseite | 1 | ✅ |
| A5.4 | Test | Testfälle: nur Autoren mit Büchern, E-Mail bleibt privat | 0,5 | ✅ |

### Story A6 – Wer wir sind
*Als Besucher möchte ich wissen, wer hinter dem Shop steht.*

| Nr. | Bereich | Task | Std. | Status |
|---|---|---|---|---|
| A6.1 | Design | Seite mit Familiengeschichte: sechs Personen als Karten, Chronik 1979–2026, Werte | 1,5 | ✅ |
| A6.2 | Frontend | Seite `#/wer-wir-sind`; Hinweise auf Startseite, in Kopf- und Fußzeile | 1 | ✅ |
| A6.3 | Test | Im Browser geprüft: Darstellung, Links zu „Autor werden“ | 0,5 | ✅ |

---

## Zusammenfassung

| Bereich | 21 User Storys | Erweiterung 2.1.0 |
|---|---|---|
| Design | 28 | 6 |
| Frontend | 24 | 7 |
| Backend | 27 | 7 |
| DB | 12 | 2 |
| Test | 22 | 6 |
| **Gesamt** | **113 Tasks, rund 111 Std.** | **28 Tasks, rund 32 Std.** |
