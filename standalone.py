"""Build a portable preview using the Python standard library. Optional for GitHub Pages."""
import base64
from pathlib import Path
import re
import sys

root = Path(__file__).resolve().parents[1]
dest = Path(sys.argv[1]) if len(sys.argv) > 1 else root.parent / "Matchday-Lab-v6.1.html"
if dest.resolve() == root / "index.html":
    raise ValueError("Choose an output path different from the GitHub entry point.")


def text(src):
    return (root / src).read_text(encoding="utf-8")


def encode(src):
    return base64.b64encode((root / src).read_bytes()).decode("ascii")


def script(match):
    body = text(match.group(1)).replace("</script", r"<\/script")
    return "<script>\n" + body + "\n</script>"


css = text("assets/style.css")
licences = []
for family in ("Barlow", "Manrope"):
    src = f"fonts/{family}.ttf"
    css = css.replace("./" + src, "data:font/ttf;base64," + encode("assets/" + src))
    licences.append(text("assets/fonts/OFL-" + family + ".txt"))
page = text("index.html")
page = re.sub(r'<link rel="(?:manifest|apple-touch-icon)"[^>]*>', "", page)
page = page.replace("./favicon.svg", "data:image/svg+xml;base64," + encode("favicon.svg"))
page = re.sub(r'<link rel="stylesheet"[^>]*>', lambda _: "<style>\n" + css + "\n</style>", page)
page = page.replace("</head>", "<script>globalThis.MDL_STANDALONE=true</script></head>")
page = re.sub(r'<script src="\./([^"]+)"></script>', script, page)
page = page.replace("</body>", '<template id="font-licences"><pre>' + "\n".join(licences) + "</pre></template></body>")
assert '<script src=' not in page and './fonts/' not in page
dest.write_text(page, encoding="utf-8")
print("Wrote", dest, dest.stat().st_size, "bytes")
