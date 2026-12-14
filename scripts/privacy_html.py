"""Rebuild www/privacy.html (shown inside the app) from PRIVACY.md (the Play Store privacy URL)."""
import html, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
HEAD = """<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>TimplaPH Privacy Policy</title>
<link rel="stylesheet" href="fonts/fonts.css">
<style>body{margin:0;background:#fffaf0;color:#1b261f;font:17px/1.6 Nunito,system-ui,sans-serif}main{max-width:680px;margin:0 auto;padding:28px 20px 60px}h1,h2{font-family:Fredoka,sans-serif;color:#1d5c38;line-height:1.1}h1{font-size:34px}h2{font-size:22px;margin-top:28px}a{color:#1d5c38}</style></head>
<body><main>
<p><a href="index.html#about">&larr; Back to TimplaPH</a></p>
"""


def inline(s):
    s = html.escape(s, quote=False)
    s = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", s)
    s = re.sub(r"(?<![\w*])_(.+?)_(?![\w*])", r"<i>\1</i>", s)
    return re.sub(r"\[(.+?)\]\((https?://[^)]+)\)", lambda m: f'<a href="{m.group(2)}">{m.group(1)}</a>', s)


out, in_list = [], False
for line in open(os.path.join(ROOT, "PRIVACY.md"), encoding="utf-8").read().splitlines():
    if line.startswith("- "):
        if not in_list:
            out.append("<ul>"); in_list = True
        out.append(f"<li>{inline(line[2:])}</li>"); continue
    if in_list:
        out.append("</ul>"); in_list = False
    if not line.strip():
        continue
    if line.startswith("## "):
        out.append(f"<h2>{inline(line[3:])}</h2>")
    elif line.startswith("# "):
        out.append(f"<h1>{inline(line[2:])}</h1>")
    else:
        out.append(f"<p>{inline(line)}</p>")
if in_list:
    out.append("</ul>")
with open(os.path.join(ROOT, "www", "privacy.html"), "w", encoding="utf-8") as fh:
    fh.write(HEAD + "\n".join(out) + "\n</main></body></html>\n")
print("www/privacy.html updated")
