"""Build www/menu.json: the recipes from data/*.json plus the dish photo list.

The same menu.json is bundled in the app (offline copy) and served online from the
public GitHub repo, so dishes and photos added on main reach installed apps without
a new release. See MENU.md.
"""
import json, glob, os, re, sys, hashlib, datetime

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
recipes = []
for f in sorted(glob.glob(os.path.join(ROOT, "data", "*.json"))):
    recipes += json.load(open(f, encoding="utf-8"))

ids = [r["id"] for r in recipes]
dupes = {i for i in ids if ids.count(i) > 1}
if dupes:
    sys.exit(f"duplicate ids: {dupes}")
idset = set(ids)

ART = {  # illustration shape per recipe
    "bowl": "pesang-isda pancit-molo sinigang-hipon sopas batchoy misua-manok tinola nilagang-baboy sopas-upo sinigang-na-baboy bulalo arroz-caldo champorado ginataang-bilo-bilo taho ginisang-munggo kare-kare dinuguan laing bicol-express ginataang-kalabasa",
    "skewer": "inihaw-na-manok pork-bbq crispy-fishballs",
    "rolls": "lumpiang-shanghai lumpiang-sariwa turon empanada morcon embutido",
    "glass": "halo-halo sago-gulaman mango-juice green-mango-juice salabat hot-chocolate buko-pandan",
    "flan": "leche-flan ube-halaya maja-blanca biko yema polvoron",
    "leaf": "suman bibingka puto chicken-tamales pandesal",
    "noodles": "bihon-guisado pancit-luglug sotanghon-guisado pancit-canton",
    "fish": "sarsiadong-tilapia daing-na-bangus escabeche paksiw-na-isda rellenong-alimasag",
    "dip": "garlic-mayo-dip vinegar-garlic-sauce sweet-spicy-sauce vinegar-bagoong-sauce sweet-garlic-sauce sweet-sour-sauce spicy-vinegar-dip liver-paste crispy-fried-garlic achara salted-eggs tomato-salted-egg-salad",
    "sizzle": "pork-sisig",
}
art_of = {i: k for k, v in ART.items() for i in v.split()}

COLOR = {  # main food color
    "adobo": "#5a3a22", "humba": "#4a2c1a", "bistek": "#5b3a20", "pork-adobo": "#4f3020", "beef-tapa": "#6b3420",
    "kare-kare": "#d98a2b", "kaldereta": "#b8401f", "menudo": "#c4521f", "afritada": "#c94a22", "asadong-manok": "#b8401f",
    "bicol-express": "#e8d6a8", "laing": "#4a5a2a", "ginataang-kalabasa": "#f0b03a", "pininyahang-manok": "#f3dc9a",
    "sinigang-hipon": "#d9c27a", "sinigang-na-baboy": "#c9b46a", "tinola": "#e6d49a", "bulalo": "#c9a56a",
    "ube-halaya": "#6b3fa0", "halo-halo": "#8a5cc0", "leche-flan": "#f0b53a", "maja-blanca": "#f6efd9",
    "biko": "#6b3a1e", "champorado": "#4a2617", "hot-chocolate": "#5a3020", "mango-juice": "#f6b81c",
    "green-mango-juice": "#b9cf5a", "salabat": "#d9a441", "buko-pandan": "#7cc47a", "sago-gulaman": "#8a4a1e",
    "dinuguan": "#2e1a14", "pancit-luglug": "#e8742a", "bihon-guisado": "#f2e2b5", "pancit-canton": "#d9a35a",
    "sotanghon-guisado": "#efe6cf", "bringhe": "#e9b93a", "seafood-paella": "#e0662a", "sinangag": "#f1dca0",
    "arroz-caldo": "#efe0b0", "chicken-inasal": "#e2741f", "pork-sisig": "#8a4a22", "lechon-kawali": "#b86a2a",
    "pork-bbq": "#9a3a1a", "inihaw-na-manok": "#a5521f", "taho": "#efe4cf", "turon": "#c98a2a",
}
CAT_COLOR = {"basics": "#c94a22", "appetizers": "#d4892b", "soups": "#e0c47a", "meat": "#8a3a1e",
             "poultry": "#c8742a", "seafood": "#e07a4a", "vegetables": "#5e8a3a", "rice-noodles": "#e3b85a",
             "desserts": "#b07ad0"}

out = []
for r in recipes:
    r["pairs"] = [p for p in r.get("pairs", []) if p in idset and p != r["id"]]
    r.setdefault("src", [])
    r["art"] = art_of.get(r["id"], "plate")
    key = next((k for k in COLOR if k == r["id"] or (k == "adobo" and "adobo" in r["id"])), None)
    r["color"] = COLOR.get(key, CAT_COLOR[r["cat"]]) if key else CAT_COLOR[r["cat"]]
    out.append(r)

# ---- checks, so a typo in data/ never reaches installed apps ----
CATS = set(CAT_COLOR)
MEALS = {"breakfast", "lunch", "dinner", "merienda", "pulutan", "party", "holiday", "drinks", "side"}
bad = []
for r in out:
    rid = r["id"]
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", rid): bad.append(f"{rid}: id must be lowercase-words-with-dashes")
    for k in ("name", "intro", "servesText"):
        if not isinstance(r.get(k), str) or not r[k].strip(): bad.append(f"{rid}: missing {k}")
    if r.get("cat") not in CATS: bad.append(f"{rid}: cat must be one of {sorted(CATS)}")
    if not isinstance(r.get("meals"), list) or not set(r["meals"]) <= MEALS: bad.append(f"{rid}: meals must be from {sorted(MEALS)}")
    for k in ("ing", "steps"):
        if not isinstance(r.get(k), list) or not r[k] or not all(isinstance(x, str) and x.strip() for x in r[k]): bad.append(f"{rid}: {k} must be a list of text lines")
    for k in ("serves", "prep", "cook"):
        if not isinstance(r.get(k), (int, float)) or r[k] < 0: bad.append(f"{rid}: {k} must be a number")
    if not all(isinstance(u, str) and u.startswith("https://") for u in r["src"]): bad.append(f"{rid}: src links must start with https://")
    r.setdefault("local", ""); r.setdefault("region", ""); r.setdefault("tip", ""); r.setdefault("wait", "")
if bad:
    sys.exit("Recipe data problems:\n  " + "\n  ".join(bad))

# ---- dish photos: credits.json plus any www/img/dishes/<id>.jpg dropped in without a credit ----
PHOTO_DIR = os.path.join(ROOT, "www", "img", "dishes")
credits = json.load(open(os.path.join(PHOTO_DIR, "credits.json"), encoding="utf-8"))
photos = {}
for rid in idset:
    c = credits.get(rid)
    if not c:
        f = next((f"{rid}.{e}" for e in ("jpg", "jpeg", "png", "webp") if os.path.exists(os.path.join(PHOTO_DIR, f"{rid}.{e}"))), None)
        if not f: continue
        c = {"file": f, "own": True}  # your own photo: no outside credit needed
    path = os.path.join(PHOTO_DIR, c["file"])
    if not os.path.exists(path):
        print(f"warning: {rid}: photo file {c['file']} is missing, using the illustration"); continue
    # v changes whenever the picture changes, so apps download only new or edited photos
    c = {**c, "v": hashlib.sha1(open(path, "rb").read()).hexdigest()[:10]}
    photos[rid] = c
photos = dict(sorted(photos.items()))

# version = fingerprint of the content; updated = when that content last changed (kept stable
# across rebuilds so the copy bundled in the app and the online copy compare correctly)
body = {"recipes": out, "photos": photos}
version = hashlib.sha1(json.dumps(body, sort_keys=True, ensure_ascii=False).encode()).hexdigest()[:12]
dest = os.path.join(ROOT, "www", "menu.json")
try:
    old = json.load(open(dest, encoding="utf-8"))
except (OSError, ValueError):
    old = {}
updated = old.get("updated") if old.get("version") == version else datetime.datetime.now(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
menu = {"schema": 1, "version": version, "updated": updated, "photos": photos, "recipes": out}
with open(dest, "w", encoding="utf-8") as fh:
    fh.write('{"schema": 1, "version": ' + json.dumps(version) + ', "updated": ' + json.dumps(updated) + ',\n"photos": '
             + json.dumps(photos, ensure_ascii=False, separators=(",", ":")) + ',\n"recipes": [\n'
             + ",\n".join(json.dumps(r, ensure_ascii=False) for r in out) + "\n]}\n")
json.load(open(dest, encoding="utf-8"))  # sanity check
book = sum(1 for r in out if not r["src"])
print(f"{len(out)} recipes ({book} from the cookbook, {len(out)-book} web extras), {len(photos)} photos, menu {version} ({updated}) -> {dest}")

# App version shown on the About page comes from package.json, the single place to bump it.
pkg = json.load(open(os.path.join(ROOT, "package.json"), encoding="utf-8"))
with open(os.path.join(ROOT, "www", "version.js"), "w", encoding="utf-8") as fh:
    fh.write(f"window.APP_VERSION = {json.dumps(pkg['version'])};\n")
print(f"version {pkg['version']}")
