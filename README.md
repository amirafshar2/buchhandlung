# 📚 Buchhandlung

Scrum-Übungsprojekt: Online-Buchhandlung

## 🛠️ Technik

| Teil | Technik |
|---|---|
| Frontend | HTML + JavaScript (`fetch`) |
| Schnittstelle | REST-API (JSON) |
| Backend | Java |
| Datenbank-Zugriff | JDBC (SQL selbst schreiben, kein JPA) |
| Datenbank | MySQL |

**Ablauf einer Anfrage:**
`HTML/JS (fetch)` → `REST-Controller` → `Service` → `DAO (JDBC)` → `MySQL`

## 📁 Ordnerstruktur

```
buchhandlung/
├── frontend/          HTML, CSS, JavaScript
├── backend/           Java REST-API
│   ├── controller/    REST-Endpunkte (/api/...)
│   ├── service/       Geschäftslogik
│   ├── dao/           JDBC + SQL
│   └── model/         Buch, Kunde, Bestellung ...
└── database/
    └── schema.sql     Tabellen + Testdaten
```

## ▶️ Projekt starten

1. Repo klonen: `git clone https://github.com/amirafshar2/buchhandlung.git`
2. MySQL starten und `database/schema.sql` ausführen
3. `db.example.properties` kopieren → `db.properties` und eigenes DB-Passwort eintragen
4. Backend starten
5. `frontend/index.html` im Browser öffnen

## 🔀 Git-Workflow

```bash
git checkout main
git pull
git checkout -b feature/SCRUM-<Nr>-<kurzname>
# Code schreiben ...
git add .
git commit -m "SCRUM-<Nr>: was gemacht"
git push -u origin feature/SCRUM-<Nr>-<kurzname>
```

Danach auf GitHub einen **Pull Request** erstellen.

## ✅ Regeln

- ❌ Nie direkt auf `main` pushen (ist gesperrt)
- ✅ Jeder PR braucht **1 Review** von einem anderen Dev
- ✅ Vor dem PR: `git pull origin main` und Konflikte lösen
- ✅ Code muss starten + Tests grün (Definition of Done)
- ✅ Neue Tabellen/Spalten nur über `database/schema.sql`
- ✅ Neue Endpunkte vorher im Team absprechen
- ✅ Nach dem Merge: Branch löschen
- ❌ Keine Passwörter committen – `db.properties` bleibt lokal

## 👀 Pull Request & Review – wer macht was?

**1. Autor (wer den Code geschrieben hat)**
- Branch pushen → auf GitHub **„Compare & pull request“** klicken → **„Create pull request“**
- Im Team Bescheid sagen: „PR #… ist offen, wer reviewt?“

**2. Reviewer (ein anderer Dev – nie der Autor selbst!)**
- PR öffnen → Tab **„Files changed“** → Änderungen lesen
- Oben rechts **„Review changes“** klicken und wählen:
  - ✅ **Approve** = passt, kann rein
  - 💬 **Comment** = nur eine Frage / ein Hinweis
  - ❌ **Request changes** = bitte noch ändern
- Bei „Request changes“: Autor ändert den Code und pusht nochmal auf **denselben** Branch – der PR aktualisiert sich automatisch.

**3. Merge (macht der Autor)**
- Nach 1× Approve wird der grüne Button **„Merge pull request“** aktiv
- Autor klickt **Merge** → dann **„Delete branch“**
- Jetzt ist der Code auf `main` ✅

| Frage | Antwort |
|---|---|
| Wer prüft? | Ein anderer Dev aus dem Team |
| Wer gibt die Freigabe? | Der Reviewer (1 Approve reicht) |
| Wer merged auf `main`? | Der Autor, nach dem Approve |
| Darf ich meinen eigenen PR approven? | ❌ Nein, GitHub erlaubt das nicht |

**Reihenfolge Review (rotierend):** Dev 1 → Dev 2 → Dev 3 → Dev 4 → Dev 1
Im Daily Scrum fragen: *„Gibt es offene PRs? Wer reviewt?“*
