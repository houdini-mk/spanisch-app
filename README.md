# Español

Lernapp für Spanisch ab B1: Grammatikschwächen finden und beheben, Wortschatz halten, jeden Tag etwas Neues aus der spanischsprachigen Presse lesen. Läuft als Website und als Android-App mit demselben Inhalt.

- Website: https://houdini-mk.github.io/spanisch-app/
- Android: `spanisch.apk` unter [Releases](https://github.com/houdini-mk/spanisch-app/releases/latest)

## Was drin ist

- 41 Grammatikthemen mit 537 Aufgaben. Die App merkt sich je Thema die Trefferquote und übt das Schwächste zuerst.
- Trainer für elf Zeiten und Modi; falsch gebildete Formen kommen wieder.
- 359 Wörter mit Beispielsätzen in zwölf Themen, dazu selbst gemerkte Wörter. Wiederholungsplan nach FSRS-6.
- Presse von El País, BBC Mundo und anderen: Überschrift und Vorspann, dazu Aufgaben, die im Browser aus dem Artikel entstehen.
- 18 eigene Lesetexte mit Ton und Fragen, Videos, Podcasts, kommentierte Schachpartien, tägliche Schachaufgabe.
- Brücken zu Französisch, Englisch und Russisch.

Die Lerninhalte hat eine KI geschrieben. Muttersprachler haben sie nicht geprüft.

## Aufbau

| Ordner | Inhalt |
| --- | --- |
| `content/` | Grammatik, Wortschatz, Texte, Brücken, Schachpartien als lesbare Textdateien |
| `web/` | die App (JavaScript ohne Framework); `web/data/` wird aus `content/` gebaut |
| `app/` | Android-Hülle um `web/` |
| `tools/` | Bau- und Prüfprogramme |

```
python tools/build_content.py      # content/ -> web/data/*.json, mit Prüfungen
python tools/build_audio.py        # fehlende Aufnahmen erzeugen (edge-tts)
python tools/build_news.py out     # daily.json (Presse, Podcasts, Videos, Schachaufgabe)
python tools/serve.py              # http://localhost:8741/web/
```

`tools/build_dict.py` baut das Wörterbuch und braucht die Rohdaten von WikDict und FrequencyWords. Die Konjugation prüft `tools/test_conj.mjs` im Browser.

## Automatik

- `pages.yml` veröffentlicht die Website bei jeder Änderung und holt sechsmal täglich neue Artikel.
- `android.yml` baut die APK und legt sie als Release ab.

## Abgleich

Google-Anmeldung und Firestore im Projekt der Chinesisch-App, Ablage unter `users/{uid}/es/`. Die Regeln in `firestore.rules` erlauben nur den Zugriff auf eigene Daten.

## Quellen

Wörterbuch: WikDict und Wiktionary (CC BY-SA), Häufigkeiten FrequencyWords (CC BY-SA 4.0). Schachaufgaben: Lichess (CC0). FSRS-6: open-spaced-repetition (MIT). Überschriften und Vorspanne gehören den jeweiligen Medien; Global Voices steht unter CC BY 3.0, The Conversation unter CC BY-ND 4.0.
