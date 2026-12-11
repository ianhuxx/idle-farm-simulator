"""Build the self-contained offline game and the itch.io-compatible upload."""
from base64 import b64encode
import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
OUT = ROOT / "release"
OUT.mkdir(exist_ok=True)

# The same game bytes produce identical release and Pages downloads on every host.
def add_file(archive, source, name):
    entry = ZipInfo(str(name))
    entry.compress_type = ZIP_DEFLATED
    entry.external_attr = 0o100644 << 16
    archive.writestr(entry, source.read_bytes())

def encoded(file, mime):
    return "data:" + mime + ";base64," + b64encode(file.read_bytes()).decode("ascii")

html = (DIST / "index.html").read_text()
def inline_style(match):
    css = (DIST / match[1]).read_text()
    css = re.sub(r'url\(["\']?(fonts/[^)"\']+)["\']?\)', lambda m: 'url("' + encoded(DIST / m[1], "font/ttf") + '")', css)
    return "<style>" + css + "</style>"

html = re.sub(r'<link rel="stylesheet" href="([\w-]+\.css)(?:\?v=[\d.]+)?"\s*/?>', inline_style, html)
assets = {p.stem: encoded(p, "image/" + p.suffix[1:])
          for p in sorted((DIST / "assets").iterdir()) if p.suffix in {".png", ".webp"}}
html = re.sub(r'((?:src|href)=")assets/([\w-]+)\.(?:png|webp)"', lambda m: m[1] + assets[m[2]] + '"', html)
scripts = re.compile(r'<script defer src="([\w-]+\.js)(?:\?v=[\d.]+)?"></script>')
all_scripts = ['window.fieldworkAssets = ' + json.dumps(assets) + ';']
all_scripts.extend((DIST / name).read_text() for name in scripts.findall(html))
html = scripts.sub("", html)
licenses = '\n'.join(p.read_text() for p in sorted((DIST / "fonts").glob("*LICENSE.txt")))
html = html.replace("</body>", '<script type="text/plain" id="font-licenses">' + licenses + '</script>\n<script>\n' + '\n'.join(all_scripts) + '\n</script>\n</body>')
(OUT / "Fieldwork-offline.html").write_text(html)
with ZipFile(OUT / "Fieldwork-itch.zip", "w", compression=ZIP_DEFLATED) as archive:
    for file in sorted(DIST.rglob("*")):
        if file.is_file():
            add_file(archive, file, file.relative_to(DIST).as_posix())
listing_media = {
    "fieldwork-cover.png": "00-cover-630x500.png",
    "fieldwork-gameplay.jpg": "01-clover-creek-farm.jpg",
    "fieldwork-crops.jpg": "02-seed-catalog.jpg",
    "fieldwork-livestock.jpg": "03-livestock-yards.jpg",
    "fieldwork-industry.jpg": "04-clover-railhead.jpg",
    "fieldwork-buyers.jpg": "05-local-buyers.jpg",
    "fieldwork-crew.gif": "06-field-crew.gif",
    "fieldwork-workspace.webp": "07-workspace.webp",
    "fieldwork-founding.jpg": "08-farmhouse.jpg",
    "fieldwork-schedule.jpg": "09-production-schedule.jpg",
}
with ZipFile(OUT / "Fieldwork-itch-listing-kit.zip", "w", compression=ZIP_DEFLATED) as archive:
    add_file(archive, ROOT / "docs" / "itch-listing.md", "itch-listing.md")
    for name in ["Fieldwork-itch.zip", "Fieldwork-offline.html"]:
        add_file(archive, OUT / name, "uploads/" + name)
    for source, target in listing_media.items():
        add_file(archive, ROOT / "media" / source, "media/" + target)
print("Packaged", *(p.name for p in sorted(OUT.iterdir()) if p.is_file()))
(OUT / "index.html").write_text((ROOT / "scripts" / "downloads.html").read_text())
