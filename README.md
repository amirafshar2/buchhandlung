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

1. Repo klonen (nur einmal): `git clone https://github.com/amirafshar2/buchhandlung.git`
2. MySQL starten und `database/schema.sql` ausführen
3. `db.example.properties` kopieren → `db.properties` und eigenes DB-Passwort eintragen
4. Backend starten
5. `frontend/index.html` im Browser öffnen

## 🔀 Git – so einfach wie möglich

Wir arbeiten alle direkt auf `main`.

**Bevor du anfängst:**

```bash
git pull
```

**Wenn du fertig bist:**

```bash
git add .
git commit -m "Was ich gemacht habe"
git pull
git push
```

Nach jedem Push auf `main` wird die Online-Version automatisch aktualisiert. 🚀

## ✅ Regeln

- ✅ Immer **zuerst `git pull`, dann `git push`**
- ✅ Vor dem Push prüfen: Startet das Projekt ohne Fehler?
- ✅ Kurze, klare Commit-Nachrichten (z. B. `Warenkorb: Menge ändern`)
- ✅ Datenbank-Änderungen nur über Dateien im Ordner `database/`
- ✅ Vorher kurz im Team sagen, an welcher Datei du arbeitest
- ❌ Keine Passwörter committen – `db.properties` bleibt lokal

## 🆘 Hilfe bei Problemen

- **`git push` geht nicht („rejected“)?** → Zuerst `git pull`, dann nochmal `git push`.
- **Konflikt (`CONFLICT`) nach `git pull`?** → Nichts löschen, im Team-Chat melden – wir lösen es zusammen.
