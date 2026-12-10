"""Build the self-contained offline game and the itch.io-compatible upload."""
from base64 import b64encode
import json
from pathlib import Path
import re
from zipfile import ZIP_DEFLATED, ZipFile

ROOT = Path(__file__).resolve().parents[1]
DIST = ROOT / "dist"
OUT = ROOT / "release"
OUT.mkdir(exist_ok=True)

def encoded(file, mime):
    return "data:" + mime + ";base64," + b64encode(file.read_bytes()).decode("ascii")

html = (DIST / "index.html").read_text()
css = (DIST / "style.css").read_text()
css = re.sub(r'url\(["\']?(fonts/[^)"\']+)["\']?\)', lambda m: 'url("' + encoded(DIST / m[1], "font/ttf") + '")', css)
html = re.sub(r'<link\b[^>]*href="style.css"[^>]*>', lambda m: '<style>' + css + '</style>', html)
assets = {p.stem: encoded(p, "image/png") for p in sorted((DIST / "assets").glob("*.png"))}
html = re.sub(r'((?:src|href)=")assets/([\w-]+)\.png"', lambda m: m[1] + assets[m[2]] + '"', html)
html = re.sub(r'<script\b[^>]*src="(?:sim|world|app|industry|industry-world|industry-ui)\.js"[^>]*>\s*</script>', "", html)
all_scripts = ['window.fieldworkAssets = ' + json.dumps(assets) + ';']
all_scripts.extend((DIST / n).read_text() for n in ("sim.js", "industry.js", "industry-world.js", "industry-ui.js", "world.js", "app.js"))
licenses = '\n'.join(p.read_text() for p in sorted((DIST / "fonts").glob("*LICENSE.txt")))
html = html.replace("</body>", '<script type="text/plain" id="font-licenses">' + licenses + '</script>\n<script>\n' + '\n'.join(all_scripts) + '\n</script>\n</body>')
(OUT / "Fieldwork-offline.html").write_text(html)
with ZipFile(OUT / "Fieldwork-itch.zip", "w", compression=ZIP_DEFLATED) as archive:
    for file in sorted(DIST.rglob("*")):
        if file.is_file():
            archive.write(file, file.relative_to(DIST))
print("Packaged", *(p.name for p in sorted(OUT.iterdir()) if p.is_file()))
(OUT / "index.html").write_text((ROOT / "scripts" / "downloads.html").read_text())
