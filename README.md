# 📚 Bücher der besonderen Art – Online-Buchhandlung

Scrum-Übungsprojekt aus unserer Umschulung (Anwendungsentwicklung).
Als Team bauen wir gemeinsam einen Online-Buchhandel – mit Sprints, User Stories und täglichem Austausch.

🌐 **Live-Version:** https://buchhandlung.amirrezaafshar.de
(wird nach jedem Push auf `main` automatisch in ca. 1 Minute aktualisiert)

---

## 👥 Team

| Rolle | Name |
|---|---|
| Product Owner / Scrum Master | Daniel S., Yevgeniy D. |
| Entwicklung | Francesco V. (Hauptentwicklung), Amir A. (Repo, Server & Deployment), Steve H. |
| Test | Rustam S. |

## 🔄 So arbeiten wir (Scrum)

- **Product Backlog:** 21 User Storys (Registrierung, Suche, Warenkorb, Bestellung, Bewertungen, Merkliste …)
- **Sprints:** Der PO priorisiert, das Dev-Team schätzt und setzt um
- **Daily Scrum:** kurzer Austausch – was ist fertig, was kommt als Nächstes, wo hängt es?
- **Bugs:** werden im Dev-Chat gemeldet und vom Dev-Team behoben
- **Definition of Done:** Code läuft ohne Fehler, Tests grün, Änderung ist online

## 📸 Screenshots

| Startseite | Sortiment |
|---|---|
| ![Startseite](docs/screenshots/startseite.png) | ![Sortiment](docs/screenshots/sortiment.png) |

| Buchdetails | Warenkorb |
|---|---|
| ![Buchdetails](docs/screenshots/buchdetails.png) | ![Warenkorb](docs/screenshots/warenkorb.png) |

| Verwaltung (Admin) |
|---|
| ![Admin](docs/screenshots/admin.png) |

## 🛠️ Technik

| Teil | Technik |
|---|---|
| Frontend | HTML, CSS, JavaScript (ohne Framework) |
| Schnittstelle | REST-API (JSON) |
| Backend | Node.js (≥ 20) |
| Datenbank | MySQL 8 (Treiber `mysql2`) – ohne MySQL auch mit SQLite |
| Tests | `node:test` (105 Tests) |

## 📁 Projektstruktur

```
Schule Projekt/
├── app/
│   ├── server/            Backend (Node.js)
│   │   ├── server.js      HTTP-Server + REST-API
│   │   ├── config.js      Port, Pfade, Datenbank
│   │   ├── routes/        API-Endpunkte (Bücher, Bestellungen, Konto …)
│   │   ├── services/      Geschäftslogik
│   │   ├── repositories/  Datenzugriff (MySQL / SQLite / JSON)
│   │   └── db/            schema.sql + Verbindung
│   ├── public/            Frontend (index.html, css/, js/)
│   ├── data/              config.json, Startdaten (seed/)
│   └── tests/             automatische Tests
├── DOKUMENTATION.md       Was wurde wie umgesetzt
├── TASKS.md               Aufgaben / User Storys
└── *.cmd                  Startdateien für Windows
```

## ▶️ Lokal starten

- **Windows mit MySQL:** Doppelklick auf `Bücher der besonderen Art.cmd`
- **Windows ohne MySQL:** Doppelklick auf `Server-starten-nosql.cmd`
- **Mac:** im Ordner `Schule Projekt/app` → `npm install` und `npm start`

Danach im Browser: http://localhost:3456
Mehr Details: [DOKUMENTATION.md](Schule%20Projekt/DOKUMENTATION.md)

## 🔀 Git – so einfach wie möglich

Wir arbeiten alle direkt auf `main`.

```bash
git pull                       # bevor du anfängst
git add .
git commit -m "Was ich gemacht habe"
git pull
git push                       # nach ca. 1 Minute ist es online
```

- ✅ Immer **zuerst `git pull`, dann `git push`**
- ✅ Vor dem Push prüfen: Startet das Projekt ohne Fehler?
- ✅ Den Ordnernamen `Schule Projekt` bitte **nicht** umbenennen (sonst stoppt das automatische Update)
- 🆘 `git push` geht nicht („rejected“)? → erst `git pull`, dann nochmal `git push`
- 🆘 Konflikt (`CONFLICT`)? → nichts löschen, im Team-Chat melden
