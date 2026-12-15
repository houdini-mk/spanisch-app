"""Baut die veröffentlichte Website: web/ -> site/ (daily.json legt build_news.py danach hinein)."""
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SITE = ROOT / "site"
if SITE.exists():
    shutil.rmtree(SITE)
shutil.copytree(ROOT / "web", SITE, ignore=shutil.ignore_patterns("daily.json"))
(SITE / ".nojekyll").write_text("")
files = [f for f in SITE.rglob("*") if f.is_file()]
print(f"site/ fertig: {len(files)} Dateien, {sum(f.stat().st_size for f in files) / 1e6:.1f} MB")
