"""Merge data/*.json into www/recipes.json, validate links, assign illustration style."""
import json, glob, os, sys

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

dest = os.path.join(ROOT, "www", "recipes.json")
with open(dest, "w", encoding="utf-8") as fh:
    fh.write("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False) for r in out) + "\n]\n")
book = sum(1 for r in out if not r["src"])
print(f"{len(out)} recipes ({book} from the cookbook, {len(out)-book} web extras) -> {dest}")

# App version shown on the About page comes from package.json, the single place to bump it.
pkg = json.load(open(os.path.join(ROOT, "package.json"), encoding="utf-8"))
with open(os.path.join(ROOT, "www", "version.js"), "w", encoding="utf-8") as fh:
    fh.write(f"window.APP_VERSION = {json.dumps(pkg['version'])};\n")
print(f"version {pkg['version']}")
