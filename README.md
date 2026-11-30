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
