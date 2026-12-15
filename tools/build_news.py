"""Holt Presse, Podcasts, Videos und die Schachaufgabe des Tages und schreibt daily.json.

Aufruf:  python tools/build_news.py <Zielordner> [URL des bisherigen daily.json]
Läuft mehrmals täglich in GitHub Actions. Fällt eine Quelle aus, bleibt deren letzter Stand erhalten.

Rechte: Von Zeitungen werden nur Überschrift und Anriss aus dem öffentlichen RSS-Feed gezeigt, immer mit
Link zum Original. Längere Auszüge gibt es nur bei Quellen mit Creative-Commons-Lizenz.
"""
import html, io, json, re, sys, time, urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from hashlib import sha1
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit, urlunsplit

NOW = datetime.now(timezone.utc)
KEEP_DAYS = 7

EP = "https://feeds.elpais.com/mrss-s/pages/ep/site/elpais.com/"
# Name, Land, Thema, URL, höchstens n Meldungen
FEEDS = [
    ("El País", "España", "actualidad", EP + "portada", 8),
    ("El País", "España", "economia", EP + "section/economia/portada", 6),
    ("El País", "América", "america", EP + "section/america/portada", 6),
    ("El País", "España", "cultura", EP + "section/cultura/portada", 5),
    ("BBC News Mundo", "Internacional", "actualidad", "https://feeds.bbci.co.uk/mundo/rss.xml", 8),
    ("DW Español", "Internacional", "actualidad", "https://rss.dw.com/xml/rss-sp-all", 6),
    ("France 24", "Internacional", "actualidad", "https://www.france24.com/es/rss", 5),
    ("elDiario.es", "España", "actualidad", "https://www.eldiario.es/rss/", 5),
    ("El Mundo", "España", "actualidad", "https://e00-elmundo.uecdn.es/elmundo/rss/portada.xml", 5),
    ("Expansión", "España", "economia", "https://e00-expansion.uecdn.es/rss/portada.xml", 5),
    ("La Nación", "Argentina", "america", "https://www.lanacion.com.ar/arc/outboundfeeds/rss/?outputType=xml", 5),
    ("Clarín", "Argentina", "america", "https://www.clarin.com/rss/lo-ultimo/", 4),
    ("Noticias ONU", "Internacional", "actualidad", "https://news.un.org/feed/subscribe/es/news/all/rss.xml", 4),
    ("Marca", "España", "deporte", "https://e00-marca.uecdn.es/rss/portada.xml", 6),
    ("Chess.com", "Ajedrez", "ajedrez", "https://www.chess.com/es/rss/news", 5),
    ("ChessBase", "Ajedrez", "ajedrez", "https://es.chessbase.com/feed", 5),
    ("Global Voices", "Internacional", "fondo", "https://es.globalvoices.org/feed/", 5),
    ("The Conversation", "España", "fondo", "https://theconversation.com/es/articles.atom", 6),
]
# Quellen mit freier Lizenz: hier sind längere, wörtliche Auszüge erlaubt
OPEN = {"Global Voices": "CC BY 3.0", "The Conversation": "CC BY-ND 4.0"}

# Dienstmeldungen und Werbung, aus denen man nichts lernt
BLOCK = re.compile(r"hor[óo]scopo|fecha de cobro|quiniela|loter[íi]a|anses|a qu[ée] hora|d[óo]nde ver|minuto a minuto|en vivo|en directo|precio del d[óo]lar|d[óo]lar (blue|hoy)|pron[óo]stico|crucigrama|sudoku|descuento|black friday|mejores ofertas|resultados de hoy|paritaria|cu[áa]nto (cobra|gana)|aguinaldo|calendario de pagos|prestaciones de|minuto y resultado|santoral|cotizaci[óo]n|gordo de navidad|cu[áa]nta plata|regalos|mascarilla|suplementos|cumpli[óo] \d+ a[ñn]os|calendario electoral|suicid|relaciones sexuales|agresi[óo]n sexual|violaci[óo]n|abusos? sexual|s[ée]ptimo piso|temperatura|clima (hoy|en)", re.I)

PODCASTS = [
    ("Hoy en EL PAÍS", "Noticias, 15–25 min", "B2", "https://www.omnycontent.com/d/playlist/26708dff-8243-49e4-a5b6-adb700ec9cae/a7906eb0-d14b-4bc1-a048-ae30009a0e51/3ec1b1fa-5520-4b11-b8f2-ae30009a0e77/podcast.rss"),
    ("El hilo", "América Latina, una historia por semana", "B2", "https://feeds.simplecast.com/PnBY9sJF"),
    ("Radio Ambulante", "Crónicas de América Latina", "B2", "https://www.omnycontent.com/d/playlist/e73c998e-6e60-432f-8610-ae210140c5b1/b3c9b6e7-72ba-45c4-aff9-b1e7012d213b/092b66a8-4329-4183-bb12-b1e7012d216f/podcast.rss"),
    ("Acontece que no es poco", "Historia con humor, SER", "B2", "https://fapi-top.prisasd.com/podcast/playser/acontece_que_no_es_poco_1478/itunestfp/podcast.xml"),
    ("Documentos RNE", "Historia y cultura", "B2", "https://api.rtve.es/api/programas/1938/audios.rss"),
    ("Hoy Hablamos", "Para estudiantes, todos los días", "B1", "https://www.hoyhablamos.com/category/podcast/feed/"),
    ("Easy Spanish", "Conversaciones para estudiantes", "B1", "https://feeds.fireside.fm/easyspanish/rss"),
]
CHANNELS = json.loads((Path(__file__).parent / "channels.json").read_text(encoding="utf-8"))


def get(url, tries=3):
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (compatible; RSS reader)", "Accept": "*/*"})
            with urllib.request.urlopen(req, timeout=30) as r:
                return r.read()
        except Exception as e:
            if i == tries - 1:
                print("  Fehler", url[:80], e)
                return None
            time.sleep(2 * (i + 1))


local = lambda el: el.tag.split("}")[-1]


def clean(s):
    s = re.sub(r"<(script|style|figure|figcaption)\b.*?</\1>", " ", s or "", flags=re.S | re.I)
    s = html.unescape(html.unescape(re.sub(r"<[^>]+>", " ", s)))
    return re.sub(r"\s+([,.;:!?»”])", r"\1", re.sub(r"\s+", " ", s)).strip()


def paragraphs(s):
    s = re.sub(r"<(script|style|figure|figcaption|blockquote|aside)\b.*?</\1>", " ", s or "", flags=re.S | re.I)
    return [p for p in (clean(x) for x in re.findall(r"<p\b[^>]*>(.*?)</p>", s, flags=re.S | re.I)) if len(p.split()) >= 12]


def when(s):
    if not s: return None
    try: d = parsedate_to_datetime(s)
    except Exception:
        try: d = datetime.fromisoformat(s.replace("Z", "+00:00"))
        except Exception: return None
    return d if d.tzinfo else d.replace(tzinfo=timezone.utc)


def strip_tracking(u):
    p = urlsplit(u)
    q = [(k, v) for k, v in parse_qsl(p.query) if not re.match(r"utm_|at_|maca|xtor|ref$", k)]
    return urlunsplit((p.scheme, p.netloc, p.path, urlencode(q), ""))


def cut(text, n):
    """Anriss auf ganze Sätze bis höchstens n Wörter kürzen"""
    if len(text.split()) <= n: return text
    out = ""
    for s in re.split(r"(?<=[.!?»”])\s+(?=[A-ZÁÉÍÓÚ¿¡«“])", text):
        if len((out + " " + s).split()) > n: break
        out = (out + " " + s).strip()
    return out or " ".join(text.split()[:n]) + " …"


def items_of(data):
    root = ET.fromstring(data)
    for x in root.iter():
        if local(x) in ("item", "entry"):
            g = {}
            for c in x: g.setdefault(local(c), []).append(c)
            yield g


text_of = lambda g, k: (g[k][0].text or "") if k in g else ""


def news_feed(feed):
    name, land, topic, url, limit = feed
    data = get(url)
    if not data: return []
    out = []
    try: parsed = list(items_of(data))
    except ET.ParseError as e:
        print("  XML", name, e); return []
    for g in parsed:
        title = clean(text_of(g, "title"))
        raw = text_of(g, "description") or text_of(g, "summary")
        link = text_of(g, "link") or next((l.get("href") for l in g.get("link", []) if l.get("href") and l.get("rel", "alternate") == "alternate"), "")
        d = when(text_of(g, "pubDate") or text_of(g, "published") or text_of(g, "updated"))
        if BLOCK.search(title) or "/spin/" in link: continue
        if not title or not link or not d or d > NOW + timedelta(hours=2) or NOW - d > timedelta(days=KEEP_DAYS): continue
        if name == "elDiario.es":
            ps = [clean(x) for x in re.split(r"</(?:p|h2|h3|li)>|<br", raw)]
            raw = next((p for p in ps if len(p.split()) >= 12), "")
        teaser = re.sub(r"\s*(Leer(?: más)?|Seguir leyendo\.?|Read more)\s*$", "", clean(raw))
        teaser = cut(teaser, 80)
        it = dict(id=sha1(link.split("?")[0].encode()).hexdigest()[:10], src=name, land=land, topic=topic, title=title, text=[teaser], url=strip_tracking(link.strip()), t=int(d.timestamp()))
        if name in OPEN:
            body = text_of(g, "encoded") or text_of(g, "content")
            ps, n = [], 0
            for p in paragraphs(body):
                if re.search(r"Originalmente publicado|no recibe salario|Creative Commons|Suscríbete", p): continue
                w = len(p.split())
                if ps and n + w > 300: break
                ps.append(p); n += w
            if n < 80: continue
            it.update(text=ps, lic=OPEN[name])
            who = g.get("creator") or g.get("author")
            if who is not None and who:
                a = clean(who[0].text) if who[0].text and who[0].text.strip() else clean(next((c.text for c in who[0] if local(c) == "name"), ""))
                if a: it["by"] = a.split(",")[0][:80]
        elif len(teaser.split()) < 14: continue
        out.append(it)
    out.sort(key=lambda x: -x["t"])
    print(f"{name} ({topic}): {len(out)} passend")
    return out[:limit]


def podcast(p):
    name, sub, level, url = p
    data = get(url)
    if not data: return None
    eps = []
    try:
        for g in items_of(data):
            enc = g.get("enclosure")
            if not enc or not enc[0].get("url", "").startswith("http"): continue
            d = when(text_of(g, "pubDate"))
            eps.append(dict(title=clean(text_of(g, "title")), text=cut(clean(text_of(g, "description") or text_of(g, "summary")), 60), audio=enc[0].get("url").replace("http://", "https://"), dur=clean(text_of(g, "duration")), t=int(d.timestamp()) if d else 0))
            if len(eps) >= 3: break
    except ET.ParseError: return None
    print("Podcast", name, len(eps))
    return dict(name=name, sub=sub, level=level, eps=eps) if eps else None


def channel(c):
    data = get("https://www.youtube.com/feeds/videos.xml?channel_id=" + c["id"])
    if not data: return []
    out = []
    try:
        for g in items_of(data):
            link = next((l.get("href") for l in g.get("link", [])), "")
            title = clean(text_of(g, "title"))
            if "/shorts/" in link or "#short" in title.lower() or re.search(r"EN VIVO|EN DIRECTO|🔴", title): continue
            d = when(text_of(g, "published"))
            out.append(dict(id=text_of(g, "videoId"), title=title, ch=c["name"], topic=c["topic"], level=c["level"], t=int(d.timestamp()) if d else 0))
    except ET.ParseError: return []
    print("Kanal", c["name"], len(out))
    return out[:3]


def embeddable(v):
    """oEmbed antwortet nur bei Videos, die eingebettet werden dürfen"""
    try:
        with urllib.request.urlopen("https://www.youtube.com/oembed?format=json&url=https://www.youtube.com/watch?v=" + v["id"], timeout=15) as r: return r.status == 200
    except Exception: return False


def puzzle():
    """Aufgabe des Tages von Lichess (Aufgaben sind gemeinfrei, CC0)"""
    data = get("https://lichess.org/api/puzzle/daily")
    if not data: return None
    import chess, chess.pgn
    o = json.loads(data)
    g = chess.pgn.read_game(io.StringIO(o["game"]["pgn"]))
    b = g.board()
    for mv in list(g.mainline_moves())[: o["puzzle"]["initialPly"] + 1]: b.push(mv)
    start, steps = b.board_fen(), []
    side = "w" if b.turn else "b"
    es = str.maketrans("KQRBN", "RDTAC")
    for u in o["puzzle"]["solution"]:
        mv = chess.Move.from_uci(u)
        if mv not in b.legal_moves: return None
        san = b.san(mv).translate(es)
        b.push(mv); steps.append(dict(m=u, s=san, f=b.board_fen()))
    return dict(id=o["puzzle"]["id"], rating=o["puzzle"]["rating"], themes=o["puzzle"]["themes"], side=side, f=start, steps=steps)


def main():
    out = Path(sys.argv[1]); out.mkdir(parents=True, exist_ok=True)
    old = {}
    if len(sys.argv) > 2:
        data = get(sys.argv[2], 2)
        try: old = json.loads(data) if data else {}
        except ValueError: old = {}
    with ThreadPoolExecutor(8) as ex:
        lists = list(ex.map(news_feed, FEEDS))
        pods = [p for p in ex.map(podcast, PODCASTS) if p]
        vids = [v for l in ex.map(channel, CHANNELS) for v in l]
        ok = list(ex.map(embeddable, vids))
    vids = [v for v, k in zip(vids, ok) if k]
    items, seen, titles = [], set(), set()
    floor = (NOW - timedelta(days=KEEP_DAYS)).timestamp()
    for it in [x for l in lists for x in l] + old.get("news", []):
        key = it["title"].lower()[:60]
        if it["id"] in seen or key in titles or it["t"] < floor: continue
        seen.add(it["id"]); titles.add(key); items.append(it)
    items.sort(key=lambda x: -x["t"])
    have = {p["name"] for p in pods}
    pods += [p for p in old.get("podcasts", []) if p["name"] not in have]
    have = {v["ch"] for v in vids}
    vids += [v for v in old.get("videos", []) if v["ch"] not in have]
    try: pz = puzzle()
    except Exception as e: print("Schachaufgabe", e); pz = None
    res = dict(v=1, updated=int(NOW.timestamp()), news=items[:260], podcasts=pods, videos=sorted(vids, key=lambda v: -v["t"]), puzzle=pz or old.get("puzzle"))
    if not items: sys.exit("Keine Meldungen erhalten")
    (out / "daily.json").write_text(json.dumps(res, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print(len(items), "Meldungen,", len(pods), "Podcasts,", len(vids), "Videos, Schachaufgabe:", bool(res["puzzle"]), (out / "daily.json").stat().st_size // 1024, "KB")


main()
