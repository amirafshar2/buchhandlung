# buchhandlung

Scrum-Übungsprojekt: Online-Buchhandlung mit Java (Spring Boot) und MySQL

## Git-Regeln 🚀

**Setup (einmalig)**

```bash
git clone https://github.com/amirafshar2/buchhandlung.git
```

**Jede Aufgabe = eigener Branch**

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

**Regeln**

- ❌ Nie direkt auf `main` pushen
- ✅ Jeder PR braucht 1 Review von einem anderen Dev
- ✅ Vor dem PR: `git pull origin main` und Konflikte lösen
- ✅ Code muss starten + Tests grün (Definition of Done)
- ✅ Nach dem Merge: Branch löschen
- ✅ Kleine Commits, klare Nachrichten
- ❌ Keine Passwörter committen – `application.properties` bleibt lokal, Vorlage: `application-example.properties`
