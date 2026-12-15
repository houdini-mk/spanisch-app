"""Nachschlagewörterbuch aus WikDict (de, fr, ru), englischem Wiktionary und Häufigkeitsliste.
Aufruf: python -I tools/build_dict.py <Datenordner> <Ziel>"""
import csv, json, re, sqlite3, sys
from collections import defaultdict
src, out = sys.argv[1], sys.argv[2]
KEEP = {"n", "v", "adj", "adv", "prep", "conj", "pron", "interj", "num", "art", "determiner"}
POS = {"determiner": "adj", "interj": "int"}

def wik(lang):
    d = defaultdict(list)
    for w, t, good, score in sqlite3.connect(f"{src}/es-{lang}.sqlite3").execute("select written_rep, trans_list, is_good, score from translation order by is_good desc, score desc"):
        if not good and (score or 0) < 50: continue
        for x in (t or "").split("|"):
            x = x.strip()
            if x and x not in d[w] and len(x) < 40: d[w].append(x)
    return {k: ", ".join(v[:3]) for k, v in d.items()}
de, fr, ru = wik("de"), wik("fr"), wik("ru")

en = {}
word = pos = None
for line in open(f"{src}/es-en.data", encoding="utf-8"):
    line = line.rstrip("\n")
    if line == "_____": word = None
    elif word is None: word = line; gl = None
    elif line.startswith("pos: "): pos = line[5:]
    elif line.startswith("  gloss: "):
        g = re.sub(r"\s*\([^)]*\)", "", line[9:])
        if re.search(r"\b(form of|plural of|participle of|inflection of)\b", g): continue
        l = en.setdefault((word, pos), [])
        if len(l) < 3 and len(g) < 70: l.append(g)
    elif line.startswith("  g: ") and word: en.setdefault(("g", word), line[5:])

rows, seen = [], set()
for r in csv.DictReader(open(f"{src}/frequency.csv", encoding="utf-8")):
    w, p, n = r["spanish"], r["pos"], int(r["count"])
    if p not in KEEP or (w, p) in seen or n < 60 or not re.match(r"^[a-záéíóúüñ ]+$", w): continue
    e = "; ".join(en.get((w, p), []))[:110]
    d = de.get(w, "")
    if not e and not d: continue
    forms = []
    for u in (r["usage"] or "").split("|"):
        if ":" in u:
            c, f = u.split(":", 1)
            if f != w and (int(c) >= 8 or p != "v" and int(c) >= 4) and " " not in f: forms.append(f)
    seen.add((w, p))
    g = en.get(("g", w), "") if p == "n" else ""
    rows.append("|".join([w, POS.get(p, p) + (":" + g if g else ""), d, e.replace("|", "/"), fr.get(w, ""), ru.get(w, ""), ",".join(forms)]))
    if len(rows) >= 16000: break
open(out, "w", encoding="utf-8", newline="\n").write("\n".join(rows))
import os
print(len(rows), "Einträge", os.path.getsize(out) // 1024, "KB; mit Deutsch:", sum(1 for x in rows if x.split("|")[2]))
