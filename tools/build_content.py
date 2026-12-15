"""content/*.txt -> web/data/*.json, mit Prüfungen. Aufruf: python tools/build_content.py"""
import hashlib, io, json, re, sys
from pathlib import Path
import chess, chess.pgn

ROOT = Path(__file__).resolve().parent.parent
C, OUT = ROOT / "content", ROOT / "web" / "data"
OUT.mkdir(parents=True, exist_ok=True)
errors = []
err = lambda *a: errors.append(" ".join(map(str, a)))
uid = lambda s: hashlib.sha1(s.encode()).hexdigest()[:8]

def dump(name, data):
    text = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (OUT / name).write_text(text, encoding="utf-8")
    print(f"{name}: {len(text.encode()) // 1024} KB")

def blocks(text):
    cur = None
    for raw in text.splitlines():
        line = raw.rstrip()
        if line.startswith("## "):
            if cur: yield cur
            cur = ([p.strip() for p in line[3:].split("|")], [])
        elif line and cur: cur[1].append(line)
    if cur: yield cur

# ---- Grammatik
topics, seen = [], set()
for f in sorted(C.glob("grammar*.txt")):
    for head, lines in blocks(f.read_text(encoding="utf-8")):
        if len(head) != 4: err(f.name, head); continue
        t = dict(id=head[0], level=head[1], group=head[2], title=head[3], rules=[], traps=[], latam=[], bridges=[], examples=[], items=[])
        for l in lines:
            m = re.match(r"^(R|F|L|E|B (?:fr|en|ru|de)): (.+)$", l)
            if m:
                k, v = m.groups()
                if k == "R": t["rules"].append(v)
                elif k == "F": t["traps"].append(v)
                elif k == "L": t["latam"].append(v)
                elif k == "E":
                    es, de = v.split(" = ", 1); t["examples"].append([es, de])
                else: t["bridges"].append([k[2:], v])
                continue
            kind, rest = l[0], l[2:]
            if kind not in "ctfd" or l[1] != " ": err(t["id"], "Zeile?", l); continue
            if " # " not in rest: err(t["id"], "ohne Erklärung", l); continue
            body, why = rest.rsplit(" # ", 1)
            parts = [p.strip() for p in body.split("|")]
            it = dict(k=kind, q=parts[0], why=why, id=uid(t["id"] + kind + parts[0]))
            if kind == "c":
                it["o"] = parts[1:]
                if len(it["o"]) < 3 or len(set(it["o"])) != len(it["o"]): err(t["id"], "Optionen", l)
                if "___" not in it["q"]: err(t["id"], "keine Lücke", l)
                it["full"] = re.sub(r"\s+", " ", it["q"].replace("___", "" if it["o"][0] == "—" else it["o"][0]))
            elif kind == "t":
                it["a"] = [a.strip() for a in parts[1].split(" / ")]
                if "___" not in it["q"]: err(t["id"], "keine Lücke", l)
                q, first, n = it["q"], it["a"][0], it["q"].count("___")
                if n == 2: q = q.replace("___ ___", "___")
                it["q"] = q
                if q.count("___") != 1: err(t["id"], "Lücken", l)
                it["full"] = re.sub(r"\s*\([^)]*\)\s*$", "", q).replace("___", first)
            elif kind == "f":
                m = re.search(r"\{([^>}]*)>([^}]*)\}", it["q"])
                if it["q"].count("{") > 1: err(t["id"], "zwei Fehler", l)
                it["full"] = re.sub(r"\s+", " ", re.sub(r"\{[^>}]*>([^}]*)\}", r"\1", it["q"]))
                if m: it["bad"], it["good"] = m.group(1), m.group(2)
            else:
                it["a"] = [a.strip() for a in parts[1].split(" / ")]
                it["full"] = it["a"][0] + ("" if it["a"][0][-1] in "?!." else ".")
            it["full"] = re.sub(r"^\([^)]*\)\s*", "", it["full"]).strip()
            if kind != "d": it["full"] = re.sub(r"\s*\([^)]*\)\s*$", "", it["full"])
            if it["id"] in seen: err("doppelt", l)
            seen.add(it["id"]); t["items"].append(it)
        if len(t["items"]) < 10: err(t["id"], "nur", len(t["items"]), "Aufgaben")
        if not t["rules"] or not t["examples"]: err(t["id"], "Regel/Beispiel fehlt")
        topics.append(t)
dump("grammar.json", topics)
print(len(topics), "Themen,", sum(len(t["items"]) for t in topics), "Aufgaben")

# ---- Wortschatz
words, ids = [], {}
themes = []
for head, lines in blocks((C / "vocab.txt").read_text(encoding="utf-8")):
    themes.append(head)
    for l in lines:
        p = [x.strip() for x in l.split(" | ")]
        if len(p) not in (4, 5): err("vocab", l); continue
        key = re.sub(r"^(el|la|los|las) ", "", p[0])
        if p[0] in ids: continue
        ids[p[0]] = 1
        w = dict(id=uid("w" + p[0]), es=p[0], lemma=key, de=p[1], ex=p[2], exde=p[3], theme=head[0])
        if len(p) == 5: w["br"] = p[4]
        words.append(w)
dump("vocab.json", dict(themes=themes, words=words)); print(len(words), "Wörter")

# ---- Brücken
br = []
for head, lines in blocks((C / "bridges.txt").read_text(encoding="utf-8")):
    rows = [[x.strip() for x in l.split(" | ")] for l in lines]
    for r in rows:
        if len(r) != 3: err("bridges", r)
    br.append(dict(id=head[0], title=head[1], rows=rows))
dump("bridges.json", br)

# ---- Texte
texts = []
for head, lines in blocks((C / "texts.txt").read_text(encoding="utf-8")):
    t = dict(id=head[0], level=head[1], theme=head[2], title=head[3], p=[], v=[], q=[])
    for l in lines:
        if l.startswith("V: "): t["v"] = [[y.strip() for y in x.split(" = ", 1)] for x in l[3:].split(";") if " = " in x]
        elif l.startswith("? "):
            p = [x.strip() for x in l[2:].split(" | ")]
            if len(p) != 4: err(t["id"], l)
            t["q"].append(dict(q=p[0], o=p[1:]))
        else: t["p"].append(l)
    n = sum(len(x.split()) for x in t["p"])
    t["words"] = n
    if len(t["q"]) != 4 or not t["v"] or n < 140: err(t["id"], len(t["q"]), n)
    texts.append(t)
dump("texts.json", texts); print(len(texts), "Texte")

# ---- Schach: Stellungen je Halbzug, Notation auf Spanisch
ES = str.maketrans("KQRBN", "RDTAC")
games, voc = [], []
for head, lines in blocks((C / "chess.txt").read_text(encoding="utf-8")):
    if head[0] == "vocab":
        voc = [[x.strip() for x in l.split("|")] for l in lines]; continue
    pgn = next(l[5:] for l in lines if l.startswith("PGN: "))
    g = chess.pgn.read_game(io.StringIO(pgn))
    if g.errors: err(head[0], g.errors)
    b, ply = g.board(), []
    ply.append(dict(f=b.board_fen()))
    for mv in g.mainline_moves():
        san = b.san(mv).translate(ES)
        pre = f"{b.fullmove_number}." if b.turn else f"{b.fullmove_number}..."
        b.push(mv); ply.append(dict(f=b.board_fen(), s=pre + san, m=mv.uci()))
    com = {int(l.split(":", 1)[0]): l.split(":", 1)[1].strip() for l in lines if re.match(r"^\d+:", l)}
    for k, v in com.items():
        if k >= len(ply): err(head[0], "Kommentar", k)
        else: ply[k]["c"] = v
    print(head[0], len(ply) - 1, "Halbzüge, matt:", b.is_checkmate())
    games.append(dict(id=head[0], title=head[1], sub=head[2], ply=ply))
dump("chess.json", dict(games=games, vocab=voc))

if errors:
    print("\nFEHLER:", *errors, sep="\n  "); sys.exit(1)
