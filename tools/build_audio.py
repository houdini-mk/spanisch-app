"""Erzeugt alle Aufnahmen mit neuronalen Stimmen (Microsoft Edge, über edge-tts).

Aufruf: python tools/build_audio.py
Schon vorhandene Dateien bleiben. Dateiname = Prüfsumme aus Stimme und Text (siehe js/audio.js).
"""
import asyncio, hashlib, json, re, ssl, sys
from pathlib import Path
import edge_tts, edge_tts.communicate as c

# Zertifikate aus dem Speicher des Betriebssystems statt aus certifi (nötig hinter Virenscannern)
for n in ("_SSL_CTX", "SSL_CTX"): setattr(c, n, ssl.create_default_context())

ROOT = Path(__file__).resolve().parent.parent
DATA, OUT = ROOT / "web" / "data", ROOT / "web" / "data" / "audio"
OUT.mkdir(parents=True, exist_ok=True)
load = lambda n: json.loads((DATA / n).read_text(encoding="utf-8"))

VOICES = dict(
    es1="es-ES-ElviraNeural", es2="es-ES-AlvaroNeural", mx="es-MX-DaliaNeural", ar="es-AR-TomasNeural",
    co="es-CO-SalomeNeural", cu="es-CU-ManuelNeural", cl="es-CL-CatalinaNeural", pr="es-PR-VictorNeural", ve="es-VE-PaolaNeural", pe="es-PE-AlexNeural")
TEXT_VOICE = {"capablanca": "cu", "chile": "cl", "inflacion": "ar", "litio": "pe", "bad-bunny": "pr", "bolivar": "ve", "espanol-mundo": "co"}

jobs = {}
def add(voice, text, rate="-5%"):
    key = hashlib.sha1(f"{voice}|{text}".encode()).hexdigest()[:12]
    jobs[key] = (VOICES[voice], text, rate)
    return key

index = {}
pick = lambda s: "es1" if int(hashlib.sha1(s.encode()).hexdigest(), 16) % 2 else "es2"
for w in load("vocab.json")["words"]:
    index[w["es"]] = add(pick(w["es"]), w["es"].replace(" / ", ", "), "-10%")
    index[w["ex"]] = add(pick(w["ex"]), w["ex"])
for t in load("grammar.json"):
    v = {"america": "mx"}.get(t["id"])
    for es, _ in t["examples"]: index[es] = add(v or pick(es), es)
    for it in t["items"]:
        s = it["full"].split("→")[-1].strip()
        voice = v or pick(s)
        if t["id"] == "america": voice = {"Argentina": "ar", "Uruguay": "ar", "Colombia": "co", "Perú": "pe", "España": "es1"}.get((re.match(r"\((\w+)\)", it["q"]) or [0, ""])[1], "mx")
        index[it["full"]] = add(voice, s)
for t in load("texts.json"):
    v = TEXT_VOICE.get(t["id"]) or pick(t["id"])
    index["t:" + t["id"]] = [add(v, p, "-8%") for p in t["p"]]
    index["v:" + t["id"]] = VOICES[v][3:5]

async def main():
    todo = [(k, j) for k, j in jobs.items() if not (OUT / f"{k}.mp3").exists()]
    print(len(jobs), "Aufnahmen, neu:", len(todo), flush=True)
    sem, done, bad = asyncio.Semaphore(6), 0, []
    async def one(k, j):
        nonlocal done
        async with sem:
            for i in range(5):
                try:
                    tmp = OUT / f"{k}.tmp"
                    await edge_tts.Communicate(j[1], j[0], rate=j[2]).save(str(tmp))
                    if tmp.stat().st_size < 1500: raise IOError("leer")
                    tmp.replace(OUT / f"{k}.mp3"); break
                except Exception as e:
                    if i == 4: bad.append((k, j[1], repr(e)))
                    await asyncio.sleep(2 * (i + 1))
            done += 1
            if done % 100 == 0: print(done, flush=True)
    await asyncio.gather(*(one(k, j) for k, j in todo))
    for f in OUT.glob("*.mp3"):
        if f.stem not in jobs: f.unlink()
    for f in OUT.glob("*.tmp"): f.unlink()
    (DATA / "audio.json").write_text(json.dumps(index, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
    print("fertig,", sum(f.stat().st_size for f in OUT.glob("*.mp3")) // 1_000_000, "MB; gescheitert:", bad)
    if bad: sys.exit(1)

asyncio.run(main())
